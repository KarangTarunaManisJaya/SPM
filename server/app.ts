import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { Express, NextFunction, Request, Response } from 'express';
import {
  appendAuditLog,
  appendLoginLog,
  formatNow,
  getDb,
  getDbRevision,
  hasActiveAdminCredential,
  hashPassword,
  isRemoteTursoConfigured,
  pingDb,
  saveDb,
  stripPassword,
  subscribeDbUpdates,
  syncFromTursoIfNeeded,
  todayIso,
  verifyPassword,
} from './db.js';
import { askSpmAssistant, ChatTurn } from './geminiAssistant.js';
import {
  ensureAnnualBipartitCycle,
  getCurrentJakartaYear,
  getJakartaNowParts,
  todayJakartaIso,
} from './bipartitHistory.js';
import { computeKtaCertificateCode, parseKtaQrPayload } from '../src/lib/ktaCert.js';
import {
  AnnouncementCategory,
  Department,
  EventCategory,
  EventExecutionMode,
  HeroMotionStyle,
  HeroSlide,
  MediaAsset,
  NewsArticle,
  NewsAttachment,
  NewsCategory,
  PkbClause,
  PkbClauseChangeType,
  PkbClauseTopic,
  PkbPeriod,
  PkbPeriodStatus,
  Poll,
  PollCategory,
  PublicPageKey,
  PublicUser,
  SpmDatabase,
  UserAccount,
} from '../src/types/spm.js';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function resolveTokenSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  return crypto.randomBytes(32).toString('hex');
}

const TOKEN_SECRET = resolveTokenSecret();

function computeServerKtaCertCode(
  user: Pick<UserAccount, 'id' | 'memberId' | 'nik' | 'joinDate'>
): string {
  const raw = `${user.id}|${user.memberId}|${user.nik}|${user.joinDate}|SPM-KTA-V2`;
  const hex = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(raw)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return `CERT-SPM-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

function toPublicUser(user: UserAccount): PublicUser {
  return {
    ...stripPassword(user),
    ktaCertCode: computeServerKtaCertCode(user),
  };
}

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function currentDuesPeriod(): string {
  const { month, year } = getJakartaNowParts();
  return `${INDONESIAN_MONTHS[month - 1] || INDONESIAN_MONTHS[0]} ${year}`;
}

function syncDuesRecordWithFinance(
  db: SpmDatabase,
  record: SpmDatabase['dues'][number],
  actorName: string
): boolean {
  const linkedId = `fin-dues-${record.id}`;
  const existingIdx = db.financeEntries.findIndex((f) => f.id === linkedId);
  if (record.status === 'Lunas') {
    const nextEntry = {
      id: linkedId,
      date: record.paidAt || todayIso(),
      type: 'pemasukan' as const,
      category: 'Iuran Anggota',
      description: `Iuran lunas ${record.memberName} (${record.period}) · ${record.method}`,
      amount: record.amount,
      recordedBy: actorName || 'Sistem Iuran SPM',
      paymentMethod:
        record.method === 'Potong Gaji (Payroll)'
          ? ('Potong Gaji (Payroll)' as const)
          : ('Transfer Bank' as const),
      referenceNo: `IURAN-${record.id.slice(-6).toUpperCase()}`,
      counterparty: record.memberName,
    };
    if (existingIdx !== -1) {
      const prev = db.financeEntries[existingIdx];
      if (
        prev.date === nextEntry.date &&
        prev.amount === nextEntry.amount &&
        prev.description === nextEntry.description &&
        prev.paymentMethod === nextEntry.paymentMethod &&
        prev.referenceNo === nextEntry.referenceNo &&
        prev.counterparty === nextEntry.counterparty
      ) {
        return false;
      }
      db.financeEntries[existingIdx] = nextEntry;
    } else {
      db.financeEntries.unshift(nextEntry);
    }
    return true;
  }
  if (existingIdx !== -1) {
    db.financeEntries.splice(existingIdx, 1);
    return true;
  }
  return false;
}

function reconcileActiveMemberDuesWithFinance(db: SpmDatabase, actorName: string): boolean {
  const visibleUserIds = new Set(
    db.users.filter((u) => !isHiddenSuperAdmin(u)).map((u) => u.id)
  );
  let changed = false;
  for (const record of db.dues) {
    if (!visibleUserIds.has(record.userId)) continue;
    if (record.status === 'Lunas') {
      if (syncDuesRecordWithFinance(db, record, actorName)) {
        changed = true;
      }
    }
  }
  return changed;
}

function generateNextMemberId(users: UserAccount[]): string {
  let maxNum = 600;
  for (const u of users) {
    const match = /^SPM-FRM-(\d+)$/i.exec(u.memberId || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `SPM-FRM-${String(maxNum + 1).padStart(4, '0')}`;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function uniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
}

const VALID_SHIFTS: UserAccount['shift'][] = [
  'Shift 1 (Pagi)',
  'Shift 2 (Siang)',
  'Shift 3 (Malam)',
  'Non-Shift (Office)',
];

function sanitizePublicEvent(
  evt: SpmDatabase['events'][number],
  viewerUserId?: string,
  includeStaffDetails = false
): SpmDatabase['events'][number] {
  if (includeStaffDetails) return evt;
  return {
    ...evt,
    ...(viewerUserId ? {} : { meetingLink: undefined }),
    registeredUserIds: (evt.registeredUserIds || []).map((id, i) =>
      viewerUserId && id === viewerUserId ? id : `member-${i}`
    ),
    registeredGuests: (evt.registeredGuests || []).map((_, i) => ({
      name: `Peserta Tamu ${i + 1}`,
      department: '',
      email: '',
    })),
  };
}

function isHiddenSuperAdmin(
  user?: { id?: string; username?: string; memberId?: string; email?: string } | null
): boolean {
  if (!user) return false;
  return (
    user.id === 'usr-superadmin' ||
    user.username?.toLowerCase() === 'administrator' ||
    user.memberId?.toUpperCase() === 'SPM-ADM-0000' ||
    user.email?.toLowerCase() === 'administrator@spmfarmasi.or.id'
  );
}

const VALID_POLL_CATEGORIES: PollCategory[] = [
  'Kebijakan & PKB',
  'Kesejahteraan & K3',
  'Pemilihan Pengurus',
  'Musyawarah & Agenda',
  'Umum',
];

function sanitizePollForPortal(poll: Poll, viewerId: string): Poll {
  const { voteSelections, ...rest } = poll;
  const votedIds = Array.isArray(poll.votedUserIds) ? poll.votedUserIds : [];
  const isAnonymous = poll.anonymous !== false;
  return {
    ...rest,
    category: poll.category || 'Umum',
    targetDepartmentId: poll.targetDepartmentId || 'all',
    quorumTarget: poll.quorumTarget ?? 0,
    anonymous: isAnonymous,
    allowChangeVote: Boolean(poll.allowChangeVote),
    votedUserIds: votedIds.filter((id) => id === viewerId),
    myOptionId: voteSelections ? voteSelections[viewerId] : undefined,
  };
}

function sanitizePollForAdmin(poll: Poll): Poll {
  const { voteSelections: _hiddenSelections, ...rest } = poll;
  return {
    ...rest,
    category: poll.category || 'Umum',
    targetDepartmentId: poll.targetDepartmentId || 'all',
    quorumTarget: poll.quorumTarget ?? 0,
    anonymous: poll.anonymous !== false,
    allowChangeVote: Boolean(poll.allowChangeVote),
    votedUserIds: Array.isArray(poll.votedUserIds) ? poll.votedUserIds : [],
  };
}

function generateNextComplaintTicket(complaints: SpmDatabase['complaints']): string {
  const year = getCurrentJakartaYear();
  let maxSeq = 0;
  const yearPattern = new RegExp(`^ADV-${year}-(\\d+)$`, 'i');
  for (const c of complaints) {
    const match = yearPattern.exec(c.ticketNumber || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `ADV-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\u0000-\u0020]+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function isSafeNewsAssetUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.length <= 2048;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.length <= 2048;
  }
  if (trimmed.length > 5_000_000) return false;
  if (
    /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.[^;]+|vnd\.ms-excel|vnd\.ms-powerpoint)|text\/(plain|csv));base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    ) ||
    /^data:text\/(plain|csv);charset=utf-8,/i.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function isSafeBrandLogoUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true; // empty string resets to default logo
  if (trimmed.length > 2_000_000) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.length <= 2048;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.length <= 2048;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

const VALID_HERO_MOTION_STYLES: HeroMotionStyle[] = ['kenburns', 'slide', 'zoom', 'fade'];

function isSafeHeroImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.length > 2_500_000) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.length <= 2048;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.length <= 2048;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function sanitizeHeroSlides(rawList: unknown): HeroSlide[] | null {
  if (!Array.isArray(rawList)) return null;
  const result: HeroSlide[] = [];
  for (let i = 0; i < Math.min(rawList.length, 12); i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') return null;
    const obj = item as Record<string, unknown>;
    if (!isSafeHeroImageUrl(obj.imageUrl)) return null;
    const cleanUrl = obj.imageUrl.trim();
    const cleanCaption =
      typeof obj.caption === 'string' ? obj.caption.trim().slice(0, 220) : '';
    const cleanAlt =
      typeof obj.alt === 'string' && obj.alt.trim()
        ? obj.alt.trim().slice(0, 220)
        : cleanCaption || `Dokumentasi SPM Farmasi ${i + 1}`;
    const cleanId =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 60)
        : `hero-${Date.now()}-${i + 1}`;
    result.push({
      id: cleanId,
      imageUrl: cleanUrl,
      caption: cleanCaption,
      alt: cleanAlt,
      orderIndex: i + 1,
    });
  }
  return result;
}

function sanitizeNewsAttachments(rawList: unknown): NewsAttachment[] {
  if (!Array.isArray(rawList)) return [];
  const result: NewsAttachment[] = [];
  for (const item of rawList.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<NewsAttachment>;
    if (!obj.name || !isSafeNewsAssetUrl(obj.url)) continue;
    result.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `${uniqueId('natt')}-${result.length + 1}`,
      name: String(obj.name).trim().slice(0, 140),
      fileType:
        typeof obj.fileType === 'string' && obj.fileType.trim()
          ? obj.fileType.trim().slice(0, 60)
          : 'Dokumen Lampiran',
      fileSize:
        typeof obj.fileSize === 'string' && obj.fileSize.trim()
          ? obj.fileSize.trim().slice(0, 30)
          : '-',
      url: obj.url.trim(),
      uploadedAt:
        typeof obj.uploadedAt === 'string' && obj.uploadedAt.trim()
          ? obj.uploadedAt.trim()
          : todayIso(),
    });
  }
  return result;
}

function findMediaAssetUsages(db: SpmDatabase, url: string): string[] {
  const usages: string[] = [];
  if (db.settings.logoUrl === url) {
    usages.push('Pengaturan Sistem: Logo Organisasi Aktif');
  }
  for (const slide of db.settings.heroSlides || []) {
    if (slide.imageUrl === url) {
      usages.push('Beranda: Slideshow Foto Utama');
      break;
    }
  }
  for (const n of db.news) {
    if (
      n.imageUrl === url ||
      (n.galleryUrls || []).includes(url) ||
      (n.attachments || []).some((att) => att.url === url)
    ) {
      usages.push(`Berita: ${n.title}`);
    }
  }
  for (const doc of db.documents || []) {
    if (doc.attachmentUrl === url) {
      usages.push(`Dokumen: ${doc.title}`);
    }
  }
  for (const pkb of db.pkbPeriods || []) {
    if (pkb.attachmentUrl === url) {
      usages.push(`Periode PKB: ${pkb.periodLabel}`);
    }
  }
  for (const ann of db.announcements || []) {
    if (ann.attachmentUrl === url) {
      usages.push(`Pengumuman: ${ann.title}`);
    }
  }
  for (const o of db.officers) {
    if (o.photoUrl === url) {
      usages.push(`Pengurus: ${o.name}`);
    }
  }
  for (const u of db.users) {
    if (u.avatarUrl === url) {
      usages.push(`Profil Anggota: ${u.name}`);
    }
  }
  return usages;
}

function estimateAssetSize(url: string): { fileSize: string; sizeBytes?: number } {
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',');
    const payload = commaIdx >= 0 ? url.slice(commaIdx + 1) : '';
    const isBase64 = commaIdx >= 0 && url.slice(0, commaIdx).includes(';base64');
    const bytes = isBase64
      ? Math.round((payload.length * 3) / 4)
      : decodeURIComponent(payload).length;
    if (bytes < 1024) return { fileSize: `${bytes} B`, sizeBytes: bytes };
    if (bytes < 1024 * 1024) {
      return { fileSize: `${Math.max(1, Math.round(bytes / 1024))} KB`, sizeBytes: bytes };
    }
    return { fileSize: `${(bytes / (1024 * 1024)).toFixed(1)} MB`, sizeBytes: bytes };
  }
  return { fileSize: 'Eksternal', sizeBytes: undefined };
}

function registerMediaFromArticle(
  db: SpmDatabase,
  article: NewsArticle,
  uploadedBy: string
): void {
  if (!Array.isArray(db.mediaAssets)) {
    db.mediaAssets = [];
  }
  const existingUrls = new Set(db.mediaAssets.map((m) => m.url));
  const today = article.publishedAt || todayIso();

  if (article.imageUrl && !existingUrls.has(article.imageUrl)) {
    const est = estimateAssetSize(article.imageUrl);
    db.mediaAssets.unshift({
      id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${article.title.slice(0, 42).replace(/[^a-zA-Z0-9_-]+/g, '-')}-Utama.jpg`,
      kind: 'photo',
      fileType: 'Foto Berita',
      fileSize: est.fileSize,
      sizeBytes: est.sizeBytes,
      url: article.imageUrl,
      caption: article.imageCaption,
      uploadedAt: today,
      uploadedBy,
    });
    existingUrls.add(article.imageUrl);
  }

  (article.galleryUrls || []).forEach((gUrl, idx) => {
    if (gUrl && !existingUrls.has(gUrl)) {
      const est = estimateAssetSize(gUrl);
      db.mediaAssets.unshift({
        id: `med-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        name: `${article.title.slice(0, 36).replace(/[^a-zA-Z0-9_-]+/g, '-')}-Galeri-${idx + 1}.jpg`,
        kind: 'photo',
        fileType: 'Foto Galeri',
        fileSize: est.fileSize,
        sizeBytes: est.sizeBytes,
        url: gUrl,
        uploadedAt: today,
        uploadedBy,
      });
      existingUrls.add(gUrl);
    }
  });

  (article.attachments || []).forEach((att, idx) => {
    if (att.url && !existingUrls.has(att.url)) {
      const est = estimateAssetSize(att.url);
      db.mediaAssets.unshift({
        id: `med-${Date.now()}-att-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        name: att.name,
        kind:
          att.fileType.toLowerCase().includes('foto') || att.url.startsWith('data:image/')
            ? 'photo'
            : 'document',
        fileType: att.fileType || 'Dokumen Lampiran',
        fileSize: att.fileSize || est.fileSize,
        sizeBytes: est.sizeBytes,
        url: att.url,
        uploadedAt: att.uploadedAt || today,
        uploadedBy,
      });
      existingUrls.add(att.url);
    }
  });
}

interface AuthedRequest extends Request {
  authUser?: UserAccount;
  authTokenJti?: string;
  authTokenVersion?: number;
}

const revokedTokenExpiries = new Map<string, number>();
const userTokenInvalidBefore = new Map<string, number>();

function pruneRevokedTokens(now = Date.now()): void {
  if (revokedTokenExpiries.size > 2000) {
    for (const [jti, exp] of revokedTokenExpiries.entries()) {
      if (exp <= now) revokedTokenExpiries.delete(jti);
    }
  }
}

export function revokeTokenJti(jti?: string): void {
  if (!jti) return;
  const now = Date.now();
  pruneRevokedTokens(now);
  revokedTokenExpiries.set(jti, now + TOKEN_TTL_MS);
}

export function invalidateUserTokens(userId: string): void {
  if (!userId) return;
  userTokenInvalidBefore.set(userId, Date.now());
}

interface RateBucket {
  timestamps: number[];
}

function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
  keyFn?: (req: Request) => string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const key = options.keyFn
      ? options.keyFn(req)
      : extractClientMeta(req).ipAddress || 'unknown';

    if (buckets.size > 5000) {
      for (const [k, b] of buckets.entries()) {
        b.timestamps = b.timestamps.filter((t) => t > cutoff);
        if (b.timestamps.length === 0) buckets.delete(k);
      }
    }

    const bucket = buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
    if (bucket.timestamps.length >= options.max) {
      const oldest = bucket.timestamps[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: options.message });
      return;
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    next();
  };
}

const loginFailureTracker = new Map<string, number[]>();
const passwordChangeFailureTracker = new Map<string, number[]>();

function isFailureWindowBlocked(
  tracker: Map<string, number[]>,
  key: string,
  windowMs: number,
  maxFailures: number
): { blocked: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const list = (tracker.get(key) || []).filter((t) => t > cutoff);
  if (list.length === 0) {
    tracker.delete(key);
    return { blocked: false, retryAfterSec: 0 };
  }
  tracker.set(key, list);
  if (list.length >= maxFailures) {
    const retryAfterSec = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
    return { blocked: true, retryAfterSec };
  }
  return { blocked: false, retryAfterSec: 0 };
}

function recordWindowFailure(
  tracker: Map<string, number[]>,
  key: string,
  windowMs: number
): void {
  const now = Date.now();
  const cutoff = now - windowMs;
  if (tracker.size > 3000) {
    for (const [k, arr] of tracker.entries()) {
      const filtered = arr.filter((t) => t > cutoff);
      if (filtered.length === 0) tracker.delete(k);
      else tracker.set(k, filtered);
    }
  }
  const list = (tracker.get(key) || []).filter((t) => t > cutoff);
  list.push(now);
  tracker.set(key, list);
}

function isLoginBlocked(ip: string, identifier: string): { blocked: boolean; retryAfterSec: number } {
  const cleanIdent = identifier.trim().toLowerCase();
  const perIp = isFailureWindowBlocked(loginFailureTracker, `${ip}|${cleanIdent}`, 5 * 60 * 1000, 10);
  if (perIp.blocked) return perIp;
  return isFailureWindowBlocked(loginFailureTracker, `global|${cleanIdent}`, 10 * 60 * 1000, 20);
}

function recordLoginFailure(ip: string, identifier: string): void {
  const cleanIdent = identifier.trim().toLowerCase();
  recordWindowFailure(loginFailureTracker, `${ip}|${cleanIdent}`, 5 * 60 * 1000);
  recordWindowFailure(loginFailureTracker, `global|${cleanIdent}`, 10 * 60 * 1000);
}

function clearLoginFailures(ip: string, identifier: string): void {
  const cleanIdent = identifier.trim().toLowerCase();
  loginFailureTracker.delete(`${ip}|${cleanIdent}`);
  loginFailureTracker.delete(`global|${cleanIdent}`);
}

export function extractClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  return String(raw).replace(/^::ffff:/, '').trim() || '127.0.0.1';
}

function extractClientMeta(req: Request): { ipAddress: string; userAgent: string } {
  const ipAddress = extractClientIp(req);
  const ua = String(req.headers['user-agent'] || 'Unknown');
  const compactUa = ua.length > 80 ? ua.slice(0, 80) + '...' : ua;
  return { ipAddress, userAgent: compactUa };
}

function encodeToken(user: Pick<UserAccount, 'id' | 'tokenVersion'>): string {
  const jti = crypto.randomBytes(12).toString('hex');
  const tv = typeof user.tokenVersion === 'number' && user.tokenVersion >= 1 ? user.tokenVersion : 1;
  const payload = Buffer.from(
    JSON.stringify({ uid: user.id, iat: Date.now(), jti, tv }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function decodeToken(token: string): { uid: string; jti?: string; tv: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    if (!payload || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', TOKEN_SECRET)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid?: string;
      iat?: number;
      jti?: string;
      tv?: number;
    };
    if (!parsed.uid || typeof parsed.iat !== 'number') return null;
    const now = Date.now();
    if (now - parsed.iat > TOKEN_TTL_MS || parsed.iat > now + 60_000) return null;

    if (parsed.jti) {
      const revokedExp = revokedTokenExpiries.get(parsed.jti);
      if (revokedExp && revokedExp > now) {
        return null;
      }
    }
    const invalidBefore = userTokenInvalidBefore.get(parsed.uid);
    if (invalidBefore && parsed.iat < invalidBefore) {
      return null;
    }

    const tv = typeof parsed.tv === 'number' && parsed.tv >= 1 ? parsed.tv : 1;
    return { uid: parsed.uid, jti: parsed.jti, tv };
  } catch {
    return null;
  }
}

function bumpUserTokenVersion(user: UserAccount): void {
  user.tokenVersion = (typeof user.tokenVersion === 'number' && user.tokenVersion >= 1 ? user.tokenVersion : 1) + 1;
  invalidateUserTokens(user.id);
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next();
    return;
  }
  const decoded = decodeToken(header.slice(7).trim());
  if (!decoded) {
    next();
    return;
  }
  syncFromTursoIfNeeded(false)
    .catch(() => false)
    .then(() => {
      const db = getDb();
      const user = db.users.find((u) => u.id === decoded.uid && u.status === 'aktif');
      if (user && (user.tokenVersion || 1) === decoded.tv) {
        req.authUser = user;
        req.authTokenJti = decoded.jti;
        req.authTokenVersion = decoded.tv;
      }
      next();
    })
    .catch(next);
}

function resolveFreshAuthUser(
  req: AuthedRequest,
  res: Response,
  db: SpmDatabase,
  requiredRole?: 'staff' | 'admin'
): UserAccount | null {
  const authId = req.authUser?.id;
  if (!authId) {
    res
      .status(401)
      .json({ error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.' });
    return null;
  }
  const fresh = db.users.find((u) => u.id === authId && u.status === 'aktif');
  const tokenTv = req.authTokenVersion ?? 1;
  if (!fresh || (fresh.tokenVersion || 1) !== tokenTv) {
    res.status(401).json({ error: 'Sesi login tidak valid atau akun belum berstatus aktif.' });
    return null;
  }
  if (requiredRole === 'admin' && fresh.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus Administrator.' });
    return null;
  }
  if (requiredRole === 'staff' && fresh.role !== 'pengurus' && fresh.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus Pengurus dan Administrator.' });
    return null;
  }
  req.authUser = fresh;
  return fresh;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  optionalAuth(req, res, () => {
    if (!req.authUser) {
      res
        .status(401)
        .json({ error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.' });
      return;
    }
    next();
  });
}

function requireStaff(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.authUser || (req.authUser.role !== 'pengurus' && req.authUser.role !== 'admin')) {
      res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus Pengurus dan Administrator.' });
      return;
    }
    next();
  });
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.authUser || req.authUser.role !== 'admin') {
      res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus Administrator.' });
      return;
    }
    next();
  });
}

type AsyncRouteHandler = (
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) => Promise<void> | void;

function asyncHandler(fn: AsyncRouteHandler) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function resolvePublicBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '');
  }
  const fwdProto = req.headers['x-forwarded-proto'];
  const rawProto = Array.isArray(fwdProto)
    ? fwdProto[0]
    : (fwdProto || req.protocol || 'https').split(',')[0].trim();
  const proto = rawProto.toLowerCase() === 'http' ? 'http' : 'https';
  const rawHost = (req.get('host') || '').trim();
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost)
    ? rawHost
    : `localhost:${Number(process.env.PORT) || 3000}`;
  return `${proto}://${safeHost}`;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function attachApiErrorHandler(app: Express): void {
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server request error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Terjadi kesalahan saat menyimpan atau memproses data ke basis data.',
      });
    }
  });
}

export function isAllowedCorsOrigin(origin: string, reqHost?: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
      return true;
    }
  } catch {
    return false;
  }

  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }

  const configuredOrigins = new Set<string>();
  const addConfigured = (raw?: string) => {
    const clean = raw?.trim().replace(/\/+$/, '');
    if (clean && /^https?:\/\//i.test(clean) && !clean.includes('MY_APP_URL')) {
      configuredOrigins.add(clean.toLowerCase());
    }
  };

  addConfigured(process.env.APP_URL);
  addConfigured(process.env.VITE_API_BASE_URL);
  if (process.env.VERCEL_URL) addConfigured(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    addConfigured(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  for (const item of (process.env.ALLOWED_ORIGINS || '').split(',')) {
    addConfigured(item);
  }

  return configuredOrigins.has(origin.trim().replace(/\/+$/, '').toLowerCase());
}

function stripDangerousKeys(value: unknown, depth = 0): void {
  if (depth > 16 || !value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) {
      stripDangerousKeys(item, depth + 1);
    }
    return;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      delete record[key];
    } else {
      stripDangerousKeys(record[key], depth + 1);
    }
  }
}

const PROTECTED_ASSETS_DIR = path.resolve(process.cwd(), 'server', 'protected-assets');
const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets');

function sendProtectedFileDownload(
  res: Response,
  rawUrl: string | undefined,
  downloadFilename: string
): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  const trimmed = rawUrl.trim();
  const safeFilename =
    downloadFilename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'dokumen-spm.pdf';

  const protectedPdfMap: Record<string, string> = {
    '/api/portal/pkb-periods/pkb-2026-2028/download': 'PKB_2026_362156e8.pdf',
    '/assets/aistudio/PKB_2026_362156e8.pdf': 'PKB_2026_362156e8.pdf',
    '/api/portal/pkb-periods/pkb-2024-2026/download': 'PKB_2024_42edd604.pdf',
    '/assets/aistudio/PKB_2024_42edd604.pdf': 'PKB_2024_42edd604.pdf',
  };

  const mappedProtectedFile = protectedPdfMap[trimmed];
  if (mappedProtectedFile) {
    const resolved = path.resolve(PROTECTED_ASSETS_DIR, mappedProtectedFile);
    if (resolved.startsWith(PROTECTED_ASSETS_DIR + path.sep) && fs.existsSync(resolved)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(resolved);
      return true;
    }
    return false;
  }

  if (trimmed.startsWith('/assets/')) {
    const rel = trimmed.slice('/assets/'.length);
    const resolved = path.resolve(PUBLIC_ASSETS_DIR, rel);
    if (resolved.startsWith(PUBLIC_ASSETS_DIR + path.sep) && fs.existsSync(resolved)) {
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(resolved);
      return true;
    }
    return false;
  }

  const dataBase64Match = /^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (dataBase64Match) {
    const mime = dataBase64Match[1].toLowerCase();
    const buf = Buffer.from(dataBase64Match[2], 'base64');
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(buf);
    return true;
  }

  const dataTextMatch = /^data:(text\/(?:plain|csv));charset=utf-8,(.*)$/i.exec(trimmed);
  if (dataTextMatch) {
    const mime = dataTextMatch[1].toLowerCase();
    const text = decodeURIComponent(dataTextMatch[2]);
    res.setHeader('Content-Type', `${mime}; charset=utf-8`);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(text);
    return true;
  }

  return false;
}

export function createApiApp(): Express {
  const app = express();
  const hasTrustedProxy = Boolean(
    process.env.VERCEL || process.env.K_SERVICE || process.env.TRUST_PROXY === '1'
  );
  app.set('trust proxy', hasTrustedProxy ? 1 : false);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.use((req, _res, next) => {
    stripDangerousKeys(req.body);
    stripDangerousKeys(req.query);
    next();
  });

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; media-src 'self' blob: mediastream:; connect-src 'self' ws: wss: https:; object-src 'none'; base-uri 'self'; form-action 'self'"
    );
    if (
      process.env.NODE_ENV === 'production' &&
      (req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase().startsWith('https'))
    ) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (
      req.path.startsWith('/api/auth/') ||
      req.path.startsWith('/api/admin/') ||
      req.path.startsWith('/api/portal/')
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Block legacy unauthenticated static paths for member-only PKB PDFs
  app.get(['/assets/aistudio/PKB_2026_362156e8.pdf', '/assets/aistudio/PKB_2024_42edd604.pdf'], (_req, res) => {
    res.status(401).json({
      error: 'Dokumen PKB hanya dapat diunduh oleh anggota yang sudah login melalui Portal Anggota.',
    });
  });

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isAllowedCorsOrigin(origin, req.get('host'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const loginRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    message: 'Terlalu banyak percobaan login. Silakan tunggu sebentar sebelum mencoba lagi.',
  });
  const bootstrapRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Terlalu banyak percobaan aktivasi administrator. Silakan tunggu beberapa menit.',
  });
  const registerRateLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 10,
    message: 'Terlalu banyak pendaftaran dari alamat ini. Coba lagi beberapa menit.',
  });
  const contactRateLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 10,
    message: 'Terlalu banyak pesan dikirim dalam waktu singkat. Coba lagi nanti.',
  });
  const passwordChangeRateLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 10,
    keyFn: (req) => (req as AuthedRequest).authUser?.id || extractClientIp(req),
    message: 'Terlalu banyak permintaan ubah kata sandi. Coba lagi beberapa menit.',
  });
  const apiWriteRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    keyFn: (req) => (req as AuthedRequest).authUser?.id || extractClientIp(req),
    message: 'Terlalu banyak permintaan perubahan data dalam waktu singkat. Tunggu sebentar.',
  });
  const ktaVerifyRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 40,
    keyFn: (req) => (req as AuthedRequest).authUser?.id || extractClientIp(req),
    message: 'Batas permintaan verifikasi KTA tercapai. Tunggu satu menit.',
  });
  const chatbotRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    keyFn: (req) => (req as AuthedRequest).authUser?.id || extractClientIp(req),
    message: 'Terlalu banyak pertanyaan ke asisten dalam satu menit. Tunggu sebentar.',
  });

  const writeGuard = (req: Request, res: Response, next: NextFunction): void => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    apiWriteRateLimiter(req, res, next);
  };
  app.use('/api/portal', writeGuard);
  app.use('/api/admin', writeGuard);

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      const dbStatus = await pingDb();
      res.json({ ok: dbStatus.ok, database: dbStatus.mode, revision: getDbRevision() });
    })
  );

  app.get(
    '/api/realtime/revision',
    asyncHandler(async (_req, res) => {
      await syncFromTursoIfNeeded(true);
      res.json({ revision: getDbRevision(), at: formatNow() });
    })
  );

  const MAX_SSE_CLIENTS = 100;
  const MAX_SSE_PER_IP = 10;
  let activeSseClients = 0;
  const activeSseByIp = new Map<string, number>();
  let sharedSseSyncTimer: ReturnType<typeof setInterval> | null = null;

  app.get(
    '/api/realtime/events',
    asyncHandler(async (req, res) => {
      const clientIp = extractClientIp(req);
      const ipCount = activeSseByIp.get(clientIp) || 0;
      if (activeSseClients >= MAX_SSE_CLIENTS || ipCount >= MAX_SSE_PER_IP) {
        res.status(503).json({ error: 'Koneksi pembaruan real-time sedang penuh.' });
        return;
      }

      await syncFromTursoIfNeeded(true);

      activeSseClients += 1;
      activeSseByIp.set(clientIp, ipCount + 1);
      if (!sharedSseSyncTimer && isRemoteTursoConfigured()) {
        sharedSseSyncTimer = setInterval(() => {
          if (activeSseClients > 0 && isRemoteTursoConfigured()) {
            syncFromTursoIfNeeded(true).catch(() => undefined);
          }
        }, 2500);
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }

      const sendEvent = (payload: unknown) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      sendEvent({
        type: 'db:hello',
        revision: getDbRevision(),
        at: formatNow(),
      });

      const unsubscribe = subscribeDbUpdates((event) => {
        sendEvent(event);
      });

      const keepAliveInterval = setInterval(() => {
        if (!res.writableEnded) {
          res.write(': keepalive\n\n');
        }
      }, 10000);

      const isServerless = Boolean(process.env.VERCEL);
      const maxStreamTimer = isServerless
        ? setTimeout(() => {
            cleanup();
            if (!res.writableEnded) {
              res.end();
            }
          }, 25000)
        : null;

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        activeSseClients = Math.max(0, activeSseClients - 1);
        const curIpCount = activeSseByIp.get(clientIp) || 0;
        if (curIpCount <= 1) activeSseByIp.delete(clientIp);
        else activeSseByIp.set(clientIp, curIpCount - 1);
        if (activeSseClients === 0 && sharedSseSyncTimer) {
          clearInterval(sharedSseSyncTimer);
          sharedSseSyncTimer = null;
        }
        clearInterval(keepAliveInterval);
        if (maxStreamTimer) clearTimeout(maxStreamTimer);
        unsubscribe();
      };

      req.on('close', cleanup);
      res.on('close', cleanup);
    })
  );

  app.all('/api/ws', (_req, res) => {
    res.status(426).json({ error: 'Upgrade Required: WebSocket endpoint' });
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    res.type('text/plain; charset=utf-8');
    res.send(
      ['User-agent: *', 'Allow: /', 'Disallow: /api/', '', `Sitemap: ${baseUrl}/sitemap.xml`, ''].join(
        '\n'
      )
    );
  });

  app.get(
    '/sitemap.xml',
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded();
      const db = getDb();
      const baseUrl = resolvePublicBaseUrl(req);
      const allowedPages = Array.from(
        new Set<PublicPageKey>(
          db.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak']
        )
      );
      const today = todayIso();

      const urls = [
        { loc: `${baseUrl}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
        ...allowedPages
          .filter((p) => p !== 'beranda')
          .map((page) => ({
            loc: `${baseUrl}/?page=${page}`,
            lastmod: today,
            changefreq: page === 'berita' ? 'daily' : 'weekly',
            priority: page === 'berita' ? '0.9' : '0.8',
          })),
      ];

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(
          (u) =>
            `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
        ),
        '</urlset>',
        '',
      ].join('\n');

      res.type('application/xml; charset=utf-8');
      res.send(xml);
    })
  );

  // ==========================================
  // PUBLIC BOOTSTRAP & WEBSITE DATA (GUEST FILTERED)
  // ==========================================
  app.get(
    '/api/public/overview',
    optionalAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (ensureAnnualBipartitCycle(db)) {
        await saveDb(db);
      }
      const freshAuthUser = req.authUser
        ? db.users.find((u) => u.id === req.authUser!.id && u.status !== 'nonaktif')
        : undefined;
      const isAuthenticated = Boolean(freshAuthUser);
      const allowed = new Set<PublicPageKey>(
        db.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak']
      );

      const visibleActiveUsers = db.users.filter(
        (u) => !isHiddenSuperAdmin(u) && u.status === 'aktif'
      );
      const liveCountByDeptId = new Map<string, number>();
      for (const u of visibleActiveUsers) {
        if (!u.departmentId) continue;
        liveCountByDeptId.set(u.departmentId, (liveCountByDeptId.get(u.departmentId) || 0) + 1);
      }

      const totalMembers = visibleActiveUsers.length;
      const activeDeptCount = db.departments.filter((d) => d.active).length;
      const bipartitYear = db.settings.bipartitActiveYear || getCurrentJakartaYear();
      const bipartitYearlyHistory = Array.isArray(db.settings.bipartitYearlyHistory)
        ? db.settings.bipartitYearlyHistory.map((h) => ({
            year: h.year,
            periodLabel: h.periodLabel,
            totalCases: h.totalCases,
            resolvedCases: h.resolvedCases,
            openCases: h.openCases,
            resolutionRatePct: h.resolutionRatePct,
            archivedAt: h.archivedAt,
          }))
        : [];

      res.json({
        isAuthenticated,
        settings: db.settings,
        stats: {
          totalMembers,
          activeDepartments: activeDeptCount,
          totalDepartments: db.departments.length,
          activeOfficers: db.officers.filter((o) => o.isCurrent).length,
          resolvedCases: db.complaints.filter((c) => c.status === 'Selesai').length,
          bipartitYear,
          bipartitTotalCases: db.complaints.length,
          bipartitYearlyHistory,
        },
        officers: isAuthenticated || allowed.has('struktur') ? db.officers : [],
        departments:
          isAuthenticated || allowed.has('departemen')
            ? db.departments.map((d) => ({
                ...d,
                baseMemberCount: liveCountByDeptId.get(d.id) || 0,
              }))
            : db.departments.map((d) => ({
                id: d.id,
                code: d.code,
                name: d.name,
                active: d.active,
                category: d.category,
                coordinatorName: '',
                coordinatorPhone: '',
                representativeName: '',
                baseMemberCount: 0,
                description: '',
                workPrograms: [],
                laborIssuesSummary: '',
              })),
        news: isAuthenticated || allowed.has('berita') ? db.news.filter((n) => n.status !== 'draft') : [],
        events:
          isAuthenticated || allowed.has('agenda')
            ? db.events.map((e) =>
                sanitizePublicEvent(
                  e,
                  freshAuthUser?.id,
                  freshAuthUser?.role === 'pengurus' || freshAuthUser?.role === 'admin'
                )
              )
            : [],
        announcements: db.announcements.filter((a) => a.active),
        publicAspirations:
          isAuthenticated || allowed.has('departemen')
            ? db.aspirations.map((a) => ({
                id: a.id,
                departmentId: a.departmentId,
                departmentName: a.departmentName,
                title: a.title,
                content: a.content,
                createdAt: a.createdAt,
                status: a.status,
                officialResponse: a.officialResponse,
                authorName: a.isAnonymous ? 'Anggota (Anonim)' : a.authorName,
              }))
            : [],
        publicDocuments:
          isAuthenticated || allowed.has('tentang') || allowed.has('ketenagakerjaan')
            ? db.documents.filter((d) => !d.memberOnly && d.status !== 'Draf')
            : [],
        pkbPeriods:
          isAuthenticated || allowed.has('ketenagakerjaan')
            ? [...(db.pkbPeriods || [])]
                .sort((a, b) => b.startYear - a.startYear || a.orderIndex - b.orderIndex)
                .map((period) => {
                  const linkedDoc = period.linkedDocumentId
                    ? db.documents.find((d) => d.id === period.linkedDocumentId && d.status !== 'Draf')
                    : undefined;
                  const requiresMember = Boolean(period.memberOnlyDocument || linkedDoc?.memberOnly);
                  const resolvedUrl = period.attachmentUrl || linkedDoc?.attachmentUrl;
                  const resolvedName =
                    period.attachmentName ||
                    linkedDoc?.attachmentName ||
                    (resolvedUrl ? `${linkedDoc?.title || period.periodLabel}.pdf` : undefined);
                  const sortedPages = Array.isArray(period.pages)
                    ? [...period.pages].sort((a, b) => a.pageNumber - b.pageNumber)
                    : [];
                  const totalPages = sortedPages.length;
                  const GUEST_PKB_MAX_PAGES = 4;

                  if (!isAuthenticated) {
                    const guestPages = sortedPages
                      .filter((pg, idx) => (pg.pageNumber ?? idx + 1) <= GUEST_PKB_MAX_PAGES)
                      .slice(0, GUEST_PKB_MAX_PAGES);
                    return {
                      ...period,
                      pages: guestPages,
                      totalPages,
                      guestPreviewOnly: totalPages > guestPages.length,
                      memberOnlyDocument: requiresMember || totalPages > guestPages.length,
                      attachmentUrl: undefined,
                      attachmentName: undefined,
                    };
                  }

                  return {
                    ...period,
                    pages: sortedPages,
                    totalPages,
                    guestPreviewOnly: false,
                    memberOnlyDocument: requiresMember,
                    ...(resolvedUrl ? { attachmentUrl: resolvedUrl } : {}),
                    ...(resolvedName ? { attachmentName: resolvedName } : {}),
                  };
                })
            : [],
      });
    })
  );

  // ==========================================
  // AUTHENTICATION (ALL ATTEMPTS LOGGED)
  // ==========================================
  app.get(
    '/api/auth/bootstrap-status',
    asyncHandler(async (_req, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      res.json({ needsAdminSetup: !hasActiveAdminCredential(db) });
    })
  );

  app.post(
    '/api/auth/bootstrap-admin',
    bootstrapRateLimiter,
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (hasActiveAdminCredential(db)) {
        res.status(409).json({
          error: 'Kata sandi administrator sudah aktif. Gunakan halaman masuk normal.',
        });
        return;
      }

      const { password } = (req.body || {}) as { password?: unknown };
      const cleanPassword = typeof password === 'string' ? password : '';
      if (cleanPassword.length < 8 || cleanPassword.length > 128) {
        res.status(400).json({ error: 'Kata sandi administrator harus antara 8 hingga 128 karakter.' });
        return;
      }

      const adminUser =
        db.users.find((u) => isHiddenSuperAdmin(u)) ||
        db.users.find((u) => u.role === 'admin' && u.status === 'aktif');
      if (!adminUser) {
        res.status(404).json({ error: 'Akun administrator awal tidak ditemukan.' });
        return;
      }

      adminUser.password = hashPassword(cleanPassword);
      adminUser.status = 'aktif';
      bumpUserTokenVersion(adminUser);

      const meta = extractClientMeta(req);
      const token = encodeToken(adminUser);
      appendLoginLog(db, {
        userId: adminUser.id,
        identifier: adminUser.username || 'Administrator',
        name: adminUser.name,
        memberId: adminUser.memberId,
        role: adminUser.role,
        event: 'Login',
        status: 'Berhasil',
        reason: 'Aktivasi kata sandi administrator awal',
        ...meta,
      });
      appendAuditLog(
        db,
        adminUser.name,
        adminUser.role,
        'Aktivasi Kata Sandi Administrator Awal',
        `@${adminUser.username || 'Administrator'} (${meta.ipAddress})`
      );
      await saveDb(db);
      res.status(201).json({ token, user: toPublicUser(adminUser) });
    })
  );

  app.post(
    '/api/auth/login',
    loginRateLimiter,
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded(true);
      const { username, identifier, password } = (req.body || {}) as {
        username?: string;
        identifier?: string;
        password?: string;
      };
      const db = getDb();
      const meta = extractClientMeta(req);

      const rawLoginName =
        typeof username === 'string' && username.trim()
          ? username
          : typeof identifier === 'string'
            ? identifier
            : '';
      const cleanIdentifier = rawLoginName.trim().slice(0, 120);
      const cleanPassword = typeof password === 'string' ? password.slice(0, 128) : '';

      if (!cleanIdentifier || !cleanPassword) {
        appendLoginLog(db, {
          userId: 'unknown',
          identifier: cleanIdentifier || '-',
          name: 'Tamu / Tidak Diketahui',
          memberId: '-',
          role: 'tamu',
          event: 'Login',
          status: 'Gagal',
          reason: 'Username atau kata sandi kosong',
          ...meta,
        });
        await saveDb(db);
        res
          .status(400)
          .json({ error: 'Username dan kata sandi wajib diisi sesuai data Manajemen Anggota.' });
        return;
      }

      const blockStatus = isLoginBlocked(meta.ipAddress, cleanIdentifier);
      if (blockStatus.blocked) {
        res.setHeader('Retry-After', String(blockStatus.retryAfterSec));
        res.status(429).json({
          error:
            'Terlalu banyak percobaan gagal untuk akun ini. Silakan tunggu beberapa menit sebelum mencoba lagi.',
        });
        return;
      }

      const needle = cleanIdentifier.toLowerCase();
      const user = db.users.find(
        (u) => typeof u.username === 'string' && u.username.trim().toLowerCase() === needle
      );

      const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();
      let passwordMatched = false;
      if (user) {
        if (envAdminPasscode && isHiddenSuperAdmin(user)) {
          const expectedDigest = crypto.createHash('sha256').update(envAdminPasscode).digest();
          const actualDigest = crypto.createHash('sha256').update(cleanPassword).digest();
          passwordMatched = crypto.timingSafeEqual(expectedDigest, actualDigest);
        } else {
          passwordMatched = verifyPassword(cleanPassword, user.password);
        }
      }

      if (!user || !passwordMatched) {
        recordLoginFailure(meta.ipAddress, cleanIdentifier);
        appendLoginLog(db, {
          userId: user?.id || 'unknown',
          identifier: cleanIdentifier,
          name: user?.name || 'Tidak Dikenal',
          memberId: user?.memberId || '-',
          role: user?.role || 'tamu',
          event: 'Login',
          status: 'Gagal',
          reason: user
            ? 'Kata sandi tidak sesuai Manajemen Anggota'
            : 'Username tidak terdaftar di Manajemen Anggota',
          ...meta,
        });
        await saveDb(db);
        res.status(401).json({
          error:
            'Username atau kata sandi tidak sesuai dengan data Manajemen Anggota. Akses masuk program ditolak.',
        });
        return;
      }

      if (user.status !== 'aktif') {
        const statusReason =
          user.status === 'nonaktif'
            ? 'Akun keanggotaan berstatus nonaktif di Manajemen Anggota'
            : 'Akun keanggotaan masih berstatus pending verifikasi di Manajemen Anggota';
        const statusError =
          user.status === 'nonaktif'
            ? 'Akun Anda berstatus nonaktif di Manajemen Anggota dan tidak dapat login ke program. Hubungi Sekretariat SPM.'
            : 'Akun Anda masih berstatus pending verifikasi di Manajemen Anggota. Tunggu aktivasi dari Pengurus atau Administrator sebelum login.';
        appendLoginLog(db, {
          userId: user.id,
          identifier: cleanIdentifier,
          name: user.name,
          memberId: user.memberId,
          role: user.role,
          event: 'Login',
          status: 'Gagal',
          reason: statusReason,
          ...meta,
        });
        await saveDb(db);
        res.status(403).json({ error: statusError });
        return;
      }

      clearLoginFailures(meta.ipAddress, cleanIdentifier);
      const token = encodeToken(user);
      appendLoginLog(db, {
        userId: user.id,
        identifier: user.username || cleanIdentifier,
        name: user.name,
        memberId: user.memberId,
        role: user.role,
        event: 'Login',
        status: 'Berhasil',
        reason: 'Login berhasil (sesuai Manajemen Anggota)',
        ...meta,
      });
      appendAuditLog(db, user.name, user.role, 'Masuk ke Sistem', `Login @${user.username || cleanIdentifier} (${meta.ipAddress})`);
      await saveDb(db);

      res.json({ token, user: toPublicUser(user) });
    })
  );

  app.post(
    '/api/auth/logout',
    optionalAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const meta = extractClientMeta(req);
      if (req.authTokenJti) {
        revokeTokenJti(req.authTokenJti);
      }
      const allSessions = Boolean((req.body as { allSessions?: unknown } | undefined)?.allSessions);
      if (req.authUser) {
        if (allSessions) {
          const freshUser = db.users.find((u) => u.id === req.authUser!.id);
          if (freshUser) {
            bumpUserTokenVersion(freshUser);
          }
        }
        appendLoginLog(db, {
          userId: req.authUser.id,
          identifier: req.authUser.username || req.authUser.email,
          name: req.authUser.name,
          memberId: req.authUser.memberId,
          role: req.authUser.role,
          event: 'Logout',
          status: 'Berhasil',
          reason: allSessions ? 'Keluar semua sesi pengguna' : 'Keluar sesi pengguna',
          ...meta,
        });
        appendAuditLog(db, req.authUser.name, req.authUser.role, 'Keluar dari Sistem', 'Logout');
        await saveDb(db);
      }
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/auth/register',
    registerRateLimiter,
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!db.settings.registrationOpen) {
        res
          .status(403)
          .json({ error: 'Pendaftaran anggota baru sedang ditutup sementara oleh Administrator.' });
        return;
      }

      const { name, nik, username, email, password, departmentId, positionTitle, shift, phone } =
        (req.body || {}) as Partial<UserAccount>;
      const cleanName = typeof name === 'string' ? name.trim().slice(0, 120) : '';
      const cleanNik = typeof nik === 'string' ? nik.trim().slice(0, 40) : '';
      const cleanEmail = typeof email === 'string' ? email.trim().slice(0, 120) : '';
      const cleanPassword = typeof password === 'string' ? password : '';

      if (!cleanName || !cleanNik || !cleanEmail || !cleanPassword || !departmentId) {
        res.status(400).json({ error: 'Nama, NIK, Email, Departemen, dan Kata Sandi wajib diisi.' });
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Format alamat email tidak valid.' });
        return;
      }
      if (cleanPassword.length < 8 || cleanPassword.length > 128) {
        res.status(400).json({ error: 'Kata sandi harus antara 8 hingga 128 karakter.' });
        return;
      }

      const dept = db.departments.find((d) => d.id === departmentId && d.active);
      if (!dept) {
        res
          .status(400)
          .json({ error: 'Departemen yang dipilih tidak valid atau sudah nonaktif.' });
        return;
      }

      const exists = db.users.some(
        (u) =>
          u.email.toLowerCase() === cleanEmail.toLowerCase() ||
          u.nik.toLowerCase() === cleanNik.toLowerCase()
      );
      if (exists) {
        res.status(409).json({ error: 'Email atau NIK sudah terdaftar dalam sistem keanggotaan.' });
        return;
      }

      let resolvedUsername = '';
      if (typeof username === 'string' && username.trim()) {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
        if (!cleanUsername || cleanUsername.length < 3) {
          res.status(400).json({ error: 'Username minimal 3 karakter (huruf, angka, titik, underscore, atau strip).' });
          return;
        }
        if (cleanUsername === 'administrator') {
          res.status(400).json({ error: 'Username tersebut tidak dapat digunakan.' });
          return;
        }
        if (db.users.some((u) => u.username?.toLowerCase() === cleanUsername)) {
          res.status(409).json({ error: 'Username sudah digunakan oleh anggota lain.' });
          return;
        }
        resolvedUsername = cleanUsername;
      } else {
        const parts = cleanName
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        const baseSlug = (parts.slice(0, 2).join('.') || 'anggota').slice(0, 24);
        const safeBase = baseSlug === 'administrator' ? 'anggota.spm' : baseSlug;
        let candidate = safeBase;
        let suffix = 2;
        while (
          candidate === 'administrator' ||
          db.users.some((u) => u.username?.toLowerCase() === candidate)
        ) {
          candidate = `${safeBase}${suffix}`;
          suffix += 1;
        }
        resolvedUsername = candidate;
      }

      const safeShift = shift && VALID_SHIFTS.includes(shift) ? shift : 'Shift 1 (Pagi)';

      const newUser: UserAccount = {
        id: uniqueId('usr'),
        memberId: generateNextMemberId(db.users),
        nik: cleanNik,
        username: resolvedUsername,
        name: cleanName,
        email: cleanEmail,
        password: hashPassword(cleanPassword),
        tokenVersion: 1,
        role: 'anggota',
        departmentId,
        positionTitle:
          (typeof positionTitle === 'string' && positionTitle.trim().slice(0, 120)) ||
          'Karyawan / Anggota SPM',
        shift: safeShift,
        phone: (typeof phone === 'string' && phone.trim().slice(0, 40)) || '-',
        joinDate: todayIso(),
        status: 'pending',
      };

      db.users.push(newUser);

      appendAuditLog(
        db,
        newUser.name,
        'anggota',
        'Mengajukan Registrasi Anggota Baru',
        `${newUser.memberId} · @${newUser.username} (${dept?.name || departmentId}) [Menunggu Persetujuan Pengurus]`
      );
      await saveDb(db);

      res.status(201).json({
        pendingApproval: true,
        message:
          'Permintaan registrasi anggota baru berhasil disimpan dan menunggu persetujuan Pengurus SPM.',
        user: toPublicUser(newUser),
      });
    })
  );

  app.get(
    '/api/auth/me',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      res.json({ user: toPublicUser(user) });
    })
  );

  // ==========================================
  // PUBLIC INTERACTIONS (EVENTS RSVP REQUIRES LOGIN)
  // ==========================================
  app.post(
    '/api/public/events/:id/register',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const evt = db.events.find((e) => e.id === req.params.id);
      if (!evt) {
        res.status(404).json({ error: 'Agenda kegiatan tidak ditemukan.' });
        return;
      }

      if (evt.status === 'selesai') {
        res.status(400).json({ error: 'Pendaftaran untuk kegiatan ini sudah ditutup.' });
        return;
      }
      if (
        evt.registrationDeadline &&
        /^\d{4}-\d{2}-\d{2}$/.test(evt.registrationDeadline) &&
        evt.registrationDeadline < todayJakartaIso()
      ) {
        res.status(400).json({ error: 'Batas waktu pendaftaran untuk kegiatan ini sudah berakhir.' });
        return;
      }
      if (evt.status === 'penuh') {
        res.status(400).json({ error: 'Kuota peserta kegiatan sudah penuh.' });
        return;
      }

      const totalRegistered = evt.registeredUserIds.length + evt.registeredGuests.length;
      if (totalRegistered >= evt.quota) {
        res.status(400).json({ error: 'Kuota peserta kegiatan sudah penuh.' });
        return;
      }

      if (evt.registeredUserIds.includes(user.id)) {
        res.status(409).json({ error: 'Anda sudah terdaftar pada kegiatan ini.' });
        return;
      }
      evt.registeredUserIds.push(user.id);
      appendAuditLog(db, user.name, user.role, 'Mendaftar Kegiatan', evt.title);

      if (evt.registeredUserIds.length + evt.registeredGuests.length >= evt.quota) {
        evt.status = 'penuh';
      }
      await saveDb(db);
      res.json({
        event: sanitizePublicEvent(
          evt,
          user.id,
          user.role === 'pengurus' || user.role === 'admin'
        ),
      });
    })
  );

  app.delete(
    '/api/public/events/:id/register',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const evt = db.events.find((e) => e.id === req.params.id);
      if (!evt) {
        res.status(404).json({ error: 'Agenda kegiatan tidak ditemukan.' });
        return;
      }
      if (evt.status === 'selesai') {
        res.status(400).json({ error: 'Kegiatan sudah selesai, pendaftaran tidak dapat dibatalkan.' });
        return;
      }
      const idx = evt.registeredUserIds.indexOf(user.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Anda belum terdaftar pada kegiatan ini.' });
        return;
      }
      evt.registeredUserIds.splice(idx, 1);
      if (evt.status === 'penuh' && evt.registeredUserIds.length + evt.registeredGuests.length < evt.quota) {
        evt.status = 'terbuka';
      }
      appendAuditLog(db, user.name, user.role, 'Membatalkan Pendaftaran Kegiatan', evt.title);
      await saveDb(db);
      res.json({
        event: sanitizePublicEvent(
          evt,
          user.id,
          user.role === 'pengurus' || user.role === 'admin'
        ),
      });
    })
  );

  app.post(
    '/api/public/contact',
    contactRateLimiter,
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded(true);
      const { name, email, department, subject, message } = (req.body || {}) as Record<string, string>;
      const cleanName = typeof name === 'string' ? name.trim().slice(0, 120) : '';
      const cleanEmail = typeof email === 'string' ? email.trim().slice(0, 120) : '';
      const cleanSubject = typeof subject === 'string' ? subject.trim().slice(0, 160) : '';
      const cleanMessage = typeof message === 'string' ? message.trim().slice(0, 4000) : '';
      if (!cleanName || !cleanEmail || !cleanSubject || !cleanMessage) {
        res.status(400).json({ error: 'Nama, email, subjek, dan isi pesan wajib dilengkapi.' });
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Format alamat email pengirim tidak valid.' });
        return;
      }

      const db = getDb();
      const item = {
        id: uniqueId('cnt'),
        name: cleanName,
        email: cleanEmail,
        department:
          (typeof department === 'string' && department.trim().slice(0, 100)) || 'Umum / Eksternal',
        subject: cleanSubject,
        message: cleanMessage,
        createdAt: todayIso(),
        status: 'Belum Dibaca' as const,
      };
      db.contactMessages.unshift(item);
      appendAuditLog(db, cleanName, 'publik', 'Mengirim Pesan Kontak', cleanSubject);
      await saveDb(db);
      res.status(201).json({ message: item });
    })
  );

  // ==========================================
  // PORTAL ANGGOTA (AUTHENTICATED)
  // ==========================================
  app.get(
    '/api/portal/pkb-periods/:id/download',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const period = (db.pkbPeriods || []).find((p) => p.id === req.params.id);
      if (!period) {
        res.status(404).json({ error: 'Dokumen periode PKB tidak ditemukan.' });
        return;
      }
      const linkedDoc = period.linkedDocumentId
        ? db.documents.find((d) => d.id === period.linkedDocumentId)
        : undefined;
      const sourceUrl = period.attachmentUrl || linkedDoc?.attachmentUrl;
      const fileName =
        period.attachmentName ||
        linkedDoc?.attachmentName ||
        `${period.title || period.periodLabel}.pdf`;
      if (sendProtectedFileDownload(res, sourceUrl, fileName)) {
        return;
      }
      res.status(404).json({ error: 'Berkas PDF untuk periode PKB ini belum tersedia.' });
    })
  );

  app.get(
    '/api/portal/documents/:id/download',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const doc = db.documents.find((d) => d.id === req.params.id);
      if (!doc || (doc.status === 'Draf' && user.role !== 'pengurus' && user.role !== 'admin')) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const fileName = doc.attachmentName || `${doc.title}.pdf`;
      if (sendProtectedFileDownload(res, doc.attachmentUrl, fileName)) {
        return;
      }
      res.status(404).json({ error: 'Berkas lampiran dokumen tidak tersedia di server.' });
    })
  );

  app.get(
    '/api/portal/workspace',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (ensureAnnualBipartitCycle(db)) {
        await saveDb(db);
      }
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const isStaff = user.role === 'pengurus' || user.role === 'admin';
      const departmentAspirations = db.aspirations.map((a) =>
        a.isAnonymous && !isStaff && a.userId !== user.id
          ? { ...a, userId: 'anon', authorName: 'Anggota (Anonim)' }
          : a
      );

      res.json({
        user: toPublicUser(user),
        settings: db.settings,
        departments: db.departments,
        announcements: db.announcements.filter((a) => a.active),
        myAspirations: db.aspirations.filter((a) => a.userId === user.id),
        departmentAspirations,
        myComplaints: isStaff ? db.complaints : db.complaints.filter((c) => c.userId === user.id),
        myConsultations: isStaff
          ? db.consultations
          : db.consultations.filter((c) => c.userId === user.id),
        polls: db.polls.map((p) => sanitizePollForPortal(p, user.id)),
        forumThreads: db.forumThreads,
        events: db.events.map((e) => sanitizePublicEvent(e, user.id, isStaff)),
        documents: isStaff ? db.documents : db.documents.filter((d) => d.status !== 'Draf'),
        pkbPeriods: [...(db.pkbPeriods || [])].sort(
          (a, b) => b.startYear - a.startYear || a.orderIndex - b.orderIndex
        ),
        myDues: db.dues.filter((d) => d.userId === user.id),
        notifications: db.notifications.filter((n) => n.userId === 'all' || n.userId === user.id),
      });
    })
  );

  app.put(
    '/api/portal/profile',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;

      const { name, phone, shift, positionTitle, departmentId } =
        req.body as Partial<UserAccount>;
      const prevDeptId = user.departmentId;
      if (name !== undefined) {
        const trimmedName = String(name).trim().slice(0, 120);
        if (!trimmedName) {
          res.status(400).json({ error: 'Nama lengkap tidak boleh kosong.' });
          return;
        }
        user.name = trimmedName;
      }
      if (phone !== undefined) user.phone = String(phone).trim().slice(0, 40) || '-';
      if (shift !== undefined) {
        if (!VALID_SHIFTS.includes(shift)) {
          res.status(400).json({ error: 'Pilihan shift kerja tidak valid.' });
          return;
        }
        user.shift = shift;
      }
      if (positionTitle !== undefined) {
        user.positionTitle = String(positionTitle).trim().slice(0, 120) || user.positionTitle;
      }
      if (departmentId !== undefined) {
        const newDept = db.departments.find((d) => d.id === departmentId && d.active);
        if (!newDept) {
          res
            .status(400)
            .json({ error: 'Departemen yang dipilih tidak ditemukan atau nonaktif.' });
          return;
        }
        if (prevDeptId !== departmentId) {
          if (user.status === 'aktif') {
            const oldDept = db.departments.find((d) => d.id === prevDeptId);
            if (oldDept) oldDept.baseMemberCount = Math.max(0, oldDept.baseMemberCount - 1);
            newDept.baseMemberCount += 1;
          }
          user.departmentId = departmentId;
        }
      }

      for (const off of db.officers) {
        if (off.userId === user.id) {
          off.name = user.name;
          off.memberId = user.memberId;
          if (departmentId !== undefined && (!off.departmentId || off.departmentId === prevDeptId)) {
            off.departmentId = user.departmentId;
          }
        }
      }

      appendAuditLog(db, user.name, user.role, 'Memperbarui Profil Saya', user.memberId);
      await saveDb(db);
      res.json({ user: toPublicUser(user) });
    })
  );

  app.put(
    '/api/portal/password',
    requireAuth,
    passwordChangeRateLimiter,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;

      const blockKey = `pw|${user.id}`;
      const blockStatus = isFailureWindowBlocked(
        passwordChangeFailureTracker,
        blockKey,
        10 * 60 * 1000,
        5
      );
      if (blockStatus.blocked) {
        res.setHeader('Retry-After', String(blockStatus.retryAfterSec));
        res.status(429).json({
          error:
            'Terlalu banyak percobaan kata sandi saat ini yang salah. Silakan tunggu beberapa menit.',
        });
        return;
      }

      const { currentPassword, newPassword } = (req.body || {}) as {
        currentPassword?: unknown;
        newPassword?: unknown;
      };
      if (typeof currentPassword !== 'string' || !currentPassword) {
        res.status(400).json({ error: 'Kata sandi saat ini wajib diisi.' });
        return;
      }
      if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'Kata sandi baru harus terdiri dari 8 hingga 128 karakter.' });
        return;
      }
      if (!verifyPassword(currentPassword, user.password)) {
        recordWindowFailure(passwordChangeFailureTracker, blockKey, 10 * 60 * 1000);
        res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' });
        return;
      }
      if (currentPassword === newPassword) {
        res.status(400).json({ error: 'Kata sandi baru harus berbeda dengan kata sandi saat ini.' });
        return;
      }

      passwordChangeFailureTracker.delete(blockKey);
      user.password = hashPassword(newPassword);
      bumpUserTokenVersion(user);
      const token = encodeToken(user);
      appendAuditLog(db, user.name, user.role, 'Mengubah Kata Sandi Akun', user.memberId);
      await saveDb(db);
      res.json({ ok: true, token });
    })
  );

  const VALID_COMPLAINT_CATEGORIES: SpmDatabase['complaints'][number]['category'][] = [
    'Upah & Lembur',
    'Keselamatan Kerja (K3)',
    'Status Kerja & Mutasi',
    'Disiplin & SP',
    'Lainnya',
  ];
  const VALID_COMPLAINT_URGENCIES: SpmDatabase['complaints'][number]['urgency'][] = [
    'Normal',
    'Tinggi',
    'Mendesak',
  ];
  const VALID_FORUM_TOPICS: SpmDatabase['forumThreads'][number]['topic'][] = [
    'PKB & Regulasi',
    'K3 & Lingkungan Kerja',
    'Kesejahteraan',
    'Umum',
  ];

  app.post(
    '/api/portal/aspirations',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const { departmentId, title, content, isAnonymous } = (req.body || {}) as {
        departmentId?: string;
        title?: string;
        content?: string;
        isAnonymous?: boolean;
      };
      const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 160) : '';
      const cleanContent = typeof content === 'string' ? content.trim().slice(0, 4000) : '';
      if (!cleanTitle || !cleanContent) {
        res.status(400).json({ error: 'Judul dan uraian aspirasi wajib diisi.' });
        return;
      }
      const requestedDept =
        typeof departmentId === 'string' && departmentId.trim()
          ? db.departments.find((d) => d.id === departmentId.trim())
          : undefined;
      const fallbackDept = db.departments.find((d) => d.id === user.departmentId);
      const dept = requestedDept || fallbackDept;
      const targetDeptId = dept ? dept.id : user.departmentId;

      const item = {
        id: uniqueId('asp'),
        userId: user.id,
        authorName: user.name,
        isAnonymous: Boolean(isAnonymous),
        departmentId: targetDeptId,
        departmentName: dept ? dept.name : 'Umum',
        title: cleanTitle,
        content: cleanContent,
        createdAt: todayIso(),
        status: 'Baru' as const,
      };
      db.aspirations.unshift(item);
      appendAuditLog(
        db,
        user.name,
        user.role,
        'Mengirim Aspirasi',
        `${cleanTitle} (${item.departmentName})`
      );
      await saveDb(db);
      res.status(201).json({ aspiration: item });
    })
  );

  app.post(
    '/api/portal/complaints',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      if (ensureAnnualBipartitCycle(db)) {
        await saveDb(db);
      }
      const { category, urgency, subject, chronology, departmentId } = (req.body || {}) as {
        category?: string;
        urgency?: string;
        subject?: string;
        chronology?: string;
        departmentId?: string;
      };
      const cleanSubject = typeof subject === 'string' ? subject.trim().slice(0, 160) : '';
      const cleanChronology = typeof chronology === 'string' ? chronology.trim().slice(0, 5000) : '';
      if (!cleanSubject || !cleanChronology) {
        res.status(400).json({ error: 'Subjek dan kronologi pengaduan wajib diisi.' });
        return;
      }
      const safeCategory =
        category &&
        VALID_COMPLAINT_CATEGORIES.includes(
          category as SpmDatabase['complaints'][number]['category']
        )
          ? (category as SpmDatabase['complaints'][number]['category'])
          : 'Lainnya';
      const safeUrgency =
        urgency &&
        VALID_COMPLAINT_URGENCIES.includes(
          urgency as SpmDatabase['complaints'][number]['urgency']
        )
          ? (urgency as SpmDatabase['complaints'][number]['urgency'])
          : 'Normal';
      const requestedDept =
        typeof departmentId === 'string' && departmentId.trim()
          ? db.departments.find((d) => d.id === departmentId.trim())
          : undefined;
      const fallbackDept = db.departments.find((d) => d.id === user.departmentId);
      const dept = requestedDept || fallbackDept;
      const targetDeptId = dept ? dept.id : user.departmentId;
      const ticketNum = generateNextComplaintTicket(db.complaints);

      const item = {
        id: uniqueId('cmp'),
        ticketNumber: ticketNum,
        userId: user.id,
        authorName: user.name,
        departmentId: targetDeptId,
        departmentName: dept ? dept.name : 'Umum',
        category: safeCategory,
        urgency: safeUrgency,
        subject: cleanSubject,
        chronology: cleanChronology,
        createdAt: todayJakartaIso(),
        status: 'Diajukan' as const,
      };
      db.complaints.unshift(item);
      appendAuditLog(db, user.name, user.role, 'Mengajukan Pengaduan', `${ticketNum} - ${cleanSubject}`);
      await saveDb(db);
      res.status(201).json({ complaint: item });
    })
  );

  app.post(
    '/api/portal/consultations',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const { topic, text } = (req.body || {}) as { topic?: string; text?: string };
      const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 160) : '';
      const cleanText = typeof text === 'string' ? text.trim().slice(0, 4000) : '';
      if (!cleanTopic || !cleanText) {
        res.status(400).json({ error: 'Topik dan pertanyaan konsultasi wajib diisi.' });
        return;
      }
      const dept = db.departments.find((d) => d.id === user.departmentId);
      const item = {
        id: uniqueId('con'),
        userId: user.id,
        memberName: user.name,
        departmentName: dept ? dept.name : 'Umum',
        topic: cleanTopic,
        createdAt: todayIso(),
        status: 'Menunggu Balasan' as const,
        messages: [
          {
            id: uniqueId('msg'),
            senderName: user.name,
            senderRole: user.role,
            text: cleanText,
            timestamp: formatNow().slice(0, 16),
          },
        ],
      };
      db.consultations.unshift(item);
      appendAuditLog(db, user.name, user.role, 'Membuka Konsultasi Bantuan', cleanTopic);
      await saveDb(db);
      res.status(201).json({ consultation: item });
    })
  );

  app.post(
    '/api/portal/consultations/:id/reply',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const con = db.consultations.find((c) => c.id === req.params.id);
      if (!con) {
        res.status(404).json({ error: 'Sesi konsultasi tidak ditemukan.' });
        return;
      }
      const isStaff = user.role === 'pengurus' || user.role === 'admin';
      if (!isStaff && con.userId !== user.id) {
        res.status(403).json({ error: 'Tidak memiliki izin membalas konsultasi ini.' });
        return;
      }
      const { text } = (req.body || {}) as { text?: string };
      const cleanText = typeof text === 'string' ? text.trim().slice(0, 4000) : '';
      if (!cleanText) {
        res.status(400).json({ error: 'Pesan balasan tidak boleh kosong.' });
        return;
      }
      con.messages.push({
        id: uniqueId('msg'),
        senderName: user.name,
        senderRole: user.role,
        text: cleanText,
        timestamp: formatNow().slice(0, 16),
      });
      con.status = isStaff ? 'Aktif' : 'Menunggu Balasan';
      await saveDb(db);
      res.json({ consultation: con });
    })
  );

  app.post(
    '/api/portal/polls/:id/vote',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const poll = db.polls.find((p) => p.id === req.params.id);
      if (!poll) {
        res.status(404).json({ error: 'Polling tidak ditemukan.' });
        return;
      }
      if (!poll.active) {
        res.status(400).json({ error: 'Periode voting ini telah ditutup.' });
        return;
      }
      if (poll.deadline && /^\d{4}-\d{2}-\d{2}$/.test(poll.deadline) && poll.deadline < todayJakartaIso()) {
        res.status(400).json({ error: 'Batas waktu pengiriman suara untuk voting ini telah berakhir.' });
        return;
      }
      if (
        poll.targetDepartmentId &&
        poll.targetDepartmentId !== 'all' &&
        user.departmentId !== poll.targetDepartmentId
      ) {
        const targetDept = db.departments.find((d) => d.id === poll.targetDepartmentId);
        res.status(403).json({
          error: `Voting ini khusus untuk anggota departemen ${targetDept?.name || poll.targetDepartmentId}.`,
        });
        return;
      }

      const { optionId } = (req.body || {}) as { optionId?: string };
      if (!optionId || typeof optionId !== 'string') {
        res.status(400).json({ error: 'Pilih salah satu opsi terlebih dahulu.' });
        return;
      }
      const opt = poll.options.find((o) => o.id === optionId);
      if (!opt) {
        res.status(400).json({ error: 'Opsi pilihan tidak valid.' });
        return;
      }

      if (!Array.isArray(poll.votedUserIds)) {
        poll.votedUserIds = [];
      }
      if (!poll.voteSelections || typeof poll.voteSelections !== 'object') {
        poll.voteSelections = {};
      }

      const alreadyVoted = poll.votedUserIds.includes(user.id);
      if (alreadyVoted) {
        if (!poll.allowChangeVote) {
          res.status(409).json({ error: 'Anda sudah memberikan suara pada polling ini.' });
          return;
        }
        const prevOptId = poll.voteSelections[user.id];
        if (!prevOptId) {
          res.status(409).json({
            error: 'Pilihan sebelumnya tidak tercatat untuk diubah pada sesi ini.',
          });
          return;
        }
        if (prevOptId === opt.id) {
          res.json({ poll: sanitizePollForPortal(poll, user.id) });
          return;
        }
        const prevOpt = poll.options.find((o) => o.id === prevOptId);
        if (prevOpt && prevOpt.votes > 0) {
          prevOpt.votes -= 1;
        }
        opt.votes += 1;
        poll.voteSelections[user.id] = opt.id;
        appendAuditLog(db, user.name, user.role, 'Mengubah Pilihan E-Voting', poll.title);
      } else {
        opt.votes += 1;
        poll.votedUserIds.push(user.id);
        poll.voteSelections[user.id] = opt.id;
        appendAuditLog(db, user.name, user.role, 'Memberikan Suara E-Voting', poll.title);
      }

      await saveDb(db);
      res.json({ poll: sanitizePollForPortal(poll, user.id) });
    })
  );

  app.post(
    '/api/portal/forum',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const { topic, title, content } = (req.body || {}) as {
        topic?: string;
        title?: string;
        content?: string;
      };
      const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 160) : '';
      const cleanContent = typeof content === 'string' ? content.trim().slice(0, 5000) : '';
      if (!cleanTitle || !cleanContent) {
        res.status(400).json({ error: 'Judul dan isi diskusi wajib diisi.' });
        return;
      }
      const safeTopic =
        topic && VALID_FORUM_TOPICS.includes(topic as SpmDatabase['forumThreads'][number]['topic'])
          ? (topic as SpmDatabase['forumThreads'][number]['topic'])
          : 'Umum';
      const dept = db.departments.find((d) => d.id === user.departmentId);
      const thread = {
        id: uniqueId('frm'),
        authorId: user.id,
        authorName: user.name,
        departmentName: dept ? dept.name : 'Umum',
        topic: safeTopic,
        title: cleanTitle,
        content: cleanContent,
        createdAt: formatNow().slice(0, 16),
        replies: [],
      };
      db.forumThreads.unshift(thread);
      await saveDb(db);
      res.status(201).json({ thread });
    })
  );

  app.post(
    '/api/portal/forum/:id/reply',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const thread = db.forumThreads.find((t) => t.id === req.params.id);
      if (!thread) {
        res.status(404).json({ error: 'Topik diskusi tidak ditemukan.' });
        return;
      }
      const { content } = (req.body || {}) as { content?: string };
      const cleanContent = typeof content === 'string' ? content.trim().slice(0, 3000) : '';
      if (!cleanContent) {
        res.status(400).json({ error: 'Komentar tidak boleh kosong.' });
        return;
      }
      const dept = db.departments.find((d) => d.id === user.departmentId);
      thread.replies.push({
        id: uniqueId('rep'),
        authorId: user.id,
        authorName: user.name,
        departmentName: dept ? dept.name : 'Umum',
        content: cleanContent,
        createdAt: formatNow().slice(0, 16),
      });
      await saveDb(db);
      res.json({ thread });
    })
  );

  app.delete(
    '/api/portal/forum/:id',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const idx = db.forumThreads.findIndex((t) => t.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Topik diskusi tidak ditemukan.' });
        return;
      }
      const thread = db.forumThreads[idx];
      const isStaff = user.role === 'pengurus' || user.role === 'admin';
      if (!isStaff && thread.authorId !== user.id) {
        res.status(403).json({ error: 'Anda hanya dapat menghapus topik diskusi milik Anda sendiri.' });
        return;
      }
      db.forumThreads.splice(idx, 1);
      appendAuditLog(db, user.name, user.role, 'Menghapus Topik Forum', thread.title);
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/portal/notifications/read-all',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const userId = user.id;
      let markedCount = 0;
      for (const notif of db.notifications) {
        if ((notif.userId === 'all' || notif.userId === userId) && !notif.readBy.includes(userId)) {
          notif.readBy.push(userId);
          markedCount += 1;
        }
      }
      if (markedCount > 0) {
        await saveDb(db);
      }
      res.json({ ok: true, markedCount });
    })
  );

  app.post(
    '/api/portal/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const notif = db.notifications.find((n) => n.id === req.params.id);
      if (notif && !notif.readBy.includes(user.id)) {
        notif.readBy.push(user.id);
        await saveDb(db);
      }
      res.json({ ok: true });
    })
  );

  app.post('/api/portal/chatbot', requireAuth, chatbotRateLimiter, async (req: AuthedRequest, res) => {
    const { message, history, currentTab } = (req.body || {}) as {
      message?: string;
      history?: ChatTurn[];
      currentTab?: string;
    };
    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      return;
    }
    try {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = resolveFreshAuthUser(req, res, db);
      if (!user) return;
      const result = await askSpmAssistant(
        db,
        user,
        message.slice(0, 2000),
        Array.isArray(history) ? history : [],
        { currentTab: typeof currentTab === 'string' ? currentTab.slice(0, 40) : undefined }
      );
      res.json(result);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi Asisten AI SPM.';
      const status = errMsg.includes('belum dikonfigurasi') || errMsg.includes('503') ? 503 : 500;
      res.status(status).json({ error: errMsg });
    }
  });

  app.post('/api/portal/chatbot/stream', requireAuth, chatbotRateLimiter, async (req: AuthedRequest, res) => {
    const { message, history, currentTab } = (req.body || {}) as {
      message?: string;
      history?: ChatTurn[];
      currentTab?: string;
    };
    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      closed = true;
    });

    const sendEvent = (event: string, data: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      sendEvent('status', { step: 'Menghubungkan ke data live Portal SPM...' });
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const freshUser = db.users.find(
        (u) =>
          u.id === req.authUser?.id &&
          u.status === 'aktif' &&
          (u.tokenVersion || 1) === (req.authTokenVersion ?? 1)
      );
      if (!freshUser) {
        sendEvent('error', { error: 'Sesi login tidak valid atau akun belum berstatus aktif.' });
        return;
      }
      req.authUser = freshUser;
      const result = await askSpmAssistant(
        db,
        freshUser,
        message.slice(0, 2000),
        Array.isArray(history) ? history : [],
        {
          currentTab: typeof currentTab === 'string' ? currentTab.slice(0, 40) : undefined,
          onProgress: (ev) => sendEvent('status', { step: ev.step }),
        }
      );
      sendEvent('done', result);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi Asisten AI SPM.';
      sendEvent('error', { error: errMsg });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post(
    '/api/kta/verify',
    requireAuth,
    ktaVerifyRateLimiter,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!resolveFreshAuthUser(req, res, db)) return;
      const { qrPayload } = (req.body || {}) as { qrPayload?: string };
      if (!qrPayload || typeof qrPayload !== 'string' || !qrPayload.trim()) {
        res.status(400).json({ error: 'Data QR Code atau Nomor KTA tidak boleh kosong.' });
        return;
      }

      const { memberId, certCode } = parseKtaQrPayload(qrPayload.slice(0, 256));
      const normalizedId = memberId.toLowerCase();
      const matchedUser = db.users.find(
        (u) => u.memberId.toLowerCase() === normalizedId || u.nik.toLowerCase() === normalizedId
      );
      const targetUser =
        matchedUser && isHiddenSuperAdmin(matchedUser) && !isHiddenSuperAdmin(req.authUser)
          ? undefined
          : matchedUser;
      const verifiedAt = formatNow();

      if (!targetUser) {
        res.json({
          valid: false,
          statusLabel: 'TIDAK DITEMUKAN',
          reason: `Nomor KTA "${memberId}" tidak terdaftar pada basis data resmi anggota SPM Farmasi.`,
          verifiedAt,
          certificateCode: certCode || '-',
          member: null,
        });
        return;
      }

      const isStaffCaller = req.authUser!.role === 'pengurus' || req.authUser!.role === 'admin';
      const isSelfLookup = targetUser.id === req.authUser!.id;
      if (!isStaffCaller && !isSelfLookup && !certCode) {
        res.json({
          valid: false,
          statusLabel: 'KODE SERTIFIKAT WAJIB',
          reason:
            'Untuk memverifikasi kartu anggota lain, pindai QR Code KTA lengkap beserta Kode Sertifikat digitalnya.',
          verifiedAt,
          certificateCode: '-',
          member: null,
        });
        return;
      }

      const expectedServerCert = computeServerKtaCertCode(targetUser);
      const expectedLegacyCert = computeKtaCertificateCode(targetUser);
      const dept = db.departments.find((d) => d.id === targetUser.departmentId);
      const latestDues = db.dues.find((d) => d.userId === targetUser.id);
      const certMatches =
        !certCode ||
        certCode.toUpperCase() === expectedServerCert.toUpperCase() ||
        certCode.toUpperCase() === expectedLegacyCert.toUpperCase();
      const isActive = targetUser.status === 'aktif';

      let statusLabel = 'ASLI & AKTIF';
      let reason =
        'Identitas dan kode sertifikat KTA terverifikasi asli serta berstatus anggota aktif.';
      let valid = true;

      if (!certMatches) {
        valid = false;
        statusLabel = 'KODE SERTIFIKAT TIDAK COCOK';
        reason =
          'Kode sertifikat digital pada QR Code tidak sesuai dengan arsip kriptografis server.';
      } else if (!isActive) {
        valid = false;
        statusLabel = 'TIDAK AKTIF / PENDING';
        reason = `Anggota ditemukan, namun status keanggotaan saat ini adalah "${targetUser.status}".`;
      }

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Verifikasi QR KTA Digital',
        `${targetUser.memberId} (${statusLabel})`
      );
      await saveDb(db);

      const canViewMemberDetails = certMatches && (isStaffCaller || isSelfLookup || valid);
      res.json({
        valid,
        statusLabel,
        reason,
        verifiedAt,
        certificateCode: valid || isStaffCaller || isSelfLookup ? expectedServerCert : certCode || '-',
        member: canViewMemberDetails
          ? {
              memberId: targetUser.memberId,
              nik: isStaffCaller || isSelfLookup ? targetUser.nik : '••••••',
              name: targetUser.name,
              role: targetUser.role,
              departmentName: dept ? dept.name : 'Umum',
              positionTitle: targetUser.positionTitle,
              shift: targetUser.shift,
              joinDate: targetUser.joinDate,
              status: targetUser.status,
              latestDuesStatus:
                isStaffCaller || isSelfLookup
                  ? latestDues
                    ? `${latestDues.status} (${latestDues.period})`
                    : 'Terdaftar Payroll'
                  : 'Terverifikasi Internal',
            }
          : null,
      });
    })
  );

  // ==========================================
  // PANEL PENGURUS & ADMINISTRATOR (STAFF)
  // ==========================================
  app.get(
    '/api/admin/overview',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const staffUser = resolveFreshAuthUser(req, res, db, 'staff');
      if (!staffUser) return;
      if (reconcileActiveMemberDuesWithFinance(db, staffUser.name) || ensureAnnualBipartitCycle(db)) {
        await saveDb(db);
      }
      const viewerIsOwnerAdmin = isHiddenSuperAdmin(staffUser);
      const visibleUsers = db.users.filter((u) => !isHiddenSuperAdmin(u)).map(toPublicUser);
      const visibleAuditLogs = viewerIsOwnerAdmin ? db.auditLogs : [];
      const visibleLoginLogs = viewerIsOwnerAdmin ? db.loginLogs || [] : [];

      res.json({
        users: visibleUsers,
        officers: db.officers,
        departments: db.departments,
        aspirations: db.aspirations,
        complaints: db.complaints,
        consultations: db.consultations,
        polls: db.polls.map((p) => sanitizePollForAdmin(p)),
        events: db.events,
        documents: db.documents,
        pkbPeriods: [...(db.pkbPeriods || [])].sort(
          (a, b) => b.startYear - a.startYear || a.orderIndex - b.orderIndex
        ),
        mediaAssets: db.mediaAssets || [],
        news: db.news,
        announcements: db.announcements,
        financeEntries: db.financeEntries,
        dues: db.dues,
        contactMessages: db.contactMessages,
        settings: db.settings,
        auditLogs: visibleAuditLogs,
        loginLogs: visibleLoginLogs,
      });
    })
  );

  // 1. Manajemen Anggota & Pengguna
  app.post(
    '/api/admin/users',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!resolveFreshAuthUser(req, res, db, 'staff')) return;
      const {
        name,
        nik,
        email,
        username,
        memberId,
        joinDate,
        password,
        role,
        departmentId,
        positionTitle,
        shift,
        phone,
        status,
        autoUsername,
        createInitialDues,
        sendWelcomeNotification,
        syncOfficerIfPengurus,
      } = req.body as Partial<UserAccount> & {
        autoUsername?: boolean;
        createInitialDues?: boolean;
        sendWelcomeNotification?: boolean;
        syncOfficerIfPengurus?: boolean;
      };
      const cleanName = typeof name === 'string' ? name.trim().slice(0, 120) : '';
      const cleanNik = typeof nik === 'string' ? nik.trim().slice(0, 40) : '';
      const cleanEmail = typeof email === 'string' ? email.trim().slice(0, 120) : '';

      if (!cleanName || !cleanNik || !cleanEmail || !departmentId) {
        res.status(400).json({ error: 'Nama, NIK, Email, dan Departemen wajib diisi.' });
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Format alamat email tidak valid.' });
        return;
      }
      if (cleanEmail.toLowerCase() === 'administrator@spmfarmasi.or.id') {
        res.status(400).json({ error: 'Alamat email tersebut tidak dapat digunakan.' });
        return;
      }
      const dept = db.departments.find((d) => d.id === departmentId);
      if (!dept) {
        res.status(400).json({ error: 'Departemen yang dipilih tidak ditemukan.' });
        return;
      }
      if (
        db.users.some(
          (u) =>
            u.email.toLowerCase() === cleanEmail.toLowerCase() ||
            u.nik.toLowerCase() === cleanNik.toLowerCase()
        )
      ) {
        res.status(409).json({ error: 'Email atau NIK sudah digunakan anggota lain.' });
        return;
      }

      let resolvedUsername = '';
      if (typeof username === 'string' && username.trim()) {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
        if (!cleanUsername || cleanUsername.length < 3) {
          res.status(400).json({ error: 'Username minimal 3 karakter (huruf, angka, titik, underscore, atau strip).' });
          return;
        }
        if (cleanUsername === 'administrator') {
          res.status(400).json({ error: 'Username tersebut tidak dapat digunakan.' });
          return;
        }
        if (db.users.some((u) => u.username?.toLowerCase() === cleanUsername)) {
          res.status(409).json({ error: 'Username sudah digunakan oleh akun lain.' });
          return;
        }
        resolvedUsername = cleanUsername;
      } else {
        const parts = cleanName
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        const baseSlug = (parts.slice(0, 2).join('.') || 'anggota').slice(0, 24);
        const safeBase = baseSlug === 'administrator' ? 'anggota.spm' : baseSlug;
        let candidate = safeBase;
        let suffix = 2;
        while (
          candidate === 'administrator' ||
          db.users.some((u) => u.username?.toLowerCase() === candidate)
        ) {
          candidate = `${safeBase}${suffix}`;
          suffix += 1;
        }
        resolvedUsername = candidate;
      }

      let resolvedMemberId = generateNextMemberId(db.users);
      if (typeof memberId === 'string' && memberId.trim()) {
        const cleanMemberId = memberId.trim().toUpperCase().slice(0, 40);
        if (cleanMemberId === 'SPM-ADM-0000') {
          res.status(400).json({ error: 'Nomor KTA tersebut tidak dapat digunakan.' });
          return;
        }
        if (db.users.some((u) => u.memberId.toUpperCase() === cleanMemberId)) {
          res.status(409).json({ error: 'Nomor KTA sudah digunakan anggota lain.' });
          return;
        }
        resolvedMemberId = cleanMemberId;
      }

      const resolvedJoinDate =
        typeof joinDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(joinDate.trim())
          ? joinDate.trim()
          : todayIso();

      const providedPassword = typeof password === 'string' ? password.trim() : '';
      const generatedPassword = providedPassword ? undefined : crypto.randomBytes(9).toString('base64url');
      const rawPassword = providedPassword || generatedPassword!;
      if (rawPassword.length < 8 || rawPassword.length > 128) {
        res.status(400).json({ error: 'Kata sandi harus terdiri dari 8 hingga 128 karakter.' });
        return;
      }

      const validRoles: UserAccount['role'][] = ['anggota', 'pengurus', 'admin'];
      const targetRole =
        req.authUser!.role === 'admin' && role && validRoles.includes(role) ? role : 'anggota';
      const validStatuses: UserAccount['status'][] = ['aktif', 'nonaktif', 'pending'];
      const targetStatus = status && validStatuses.includes(status) ? status : 'aktif';

      const defaultShiftByCategory: UserAccount['shift'] =
        dept.category === 'Korporat & Pendukung' || dept.category === 'Kualitas & Riset'
          ? 'Non-Shift (Office)'
          : 'Shift 1 (Pagi)';
      const safeShift =
        shift && VALID_SHIFTS.includes(shift) ? shift : defaultShiftByCategory;

      const newUser: UserAccount = {
        id: uniqueId('usr'),
        memberId: resolvedMemberId,
        nik: cleanNik,
        ...(resolvedUsername ? { username: resolvedUsername } : {}),
        name: cleanName,
        email: cleanEmail,
        password: hashPassword(rawPassword),
        tokenVersion: 1,
        role: targetRole,
        departmentId,
        positionTitle: (positionTitle && String(positionTitle).trim().slice(0, 120)) || 'Karyawan',
        shift: safeShift,
        phone: (phone && String(phone).trim().slice(0, 40)) || '-',
        joinDate: resolvedJoinDate,
        status: targetStatus,
      };
      db.users.push(newUser);
      if (targetStatus === 'aktif') {
        dept.baseMemberCount += 1;
      }

      let createdDues = false;
      if (createInitialDues === true && targetStatus !== 'nonaktif') {
        db.dues.unshift({
          id: uniqueId('due'),
          userId: newUser.id,
          memberName: newUser.name,
          period: currentDuesPeriod(),
          amount: db.settings.monthlyDuesAmount,
          method: 'Potong Gaji (Payroll)',
          status: 'Menunggu Verifikasi',
        });
        createdDues = true;
      }

      let createdNotification = false;
      if (sendWelcomeNotification === true) {
        db.notifications.unshift({
          id: uniqueId('notif'),
          userId: newUser.id,
          title: 'Keanggotaan SPM Aktif',
          message: `Selamat datang ${newUser.name}. No. KTA ${newUser.memberId} (${dept.name}) telah terdaftar di Portal Anggota SPM.`,
          createdAt: formatNow(),
          readBy: [],
        });
        createdNotification = true;
      }

      let createdOfficer = false;
      if (syncOfficerIfPengurus === true && targetRole === 'pengurus') {
        const alreadyOfficer = db.officers.some(
          (o) =>
            o.userId === newUser.id ||
            o.email.toLowerCase() === cleanEmail.toLowerCase() ||
            o.name.toLowerCase() === cleanName.toLowerCase()
        );
        if (!alreadyOfficer) {
          const validOfficerPositions: SpmDatabase['officers'][number]['position'][] = [
            'Ketua',
            'Wakil Ketua',
            'Sekretaris',
            'Wakil Sekretaris',
            'Bendahara',
            'Wakil Bendahara',
            'Kepala Bidang',
            'Anggota Pengurus',
          ];
          const matchedPos = validOfficerPositions.find(
            (pos) => pos.toLowerCase() === newUser.positionTitle.toLowerCase()
          );
          db.officers.push({
            id: uniqueId('off'),
            userId: newUser.id,
            memberId: newUser.memberId,
            name: newUser.name,
            position: matchedPos || 'Anggota Pengurus',
            division: dept.name,
            departmentId: dept.id,
            period: db.settings.activePeriod,
            isCurrent: true,
            responsibilities: `Pengurus unit kerja ${dept.name} (${newUser.positionTitle})`,
            email: newUser.email,
            orderIndex: db.officers.length + 1,
          });
          createdOfficer = true;
        }
      }

      const autoNotes = [
        createdDues ? 'iuran-awal' : '',
        createdNotification ? 'notif-selamat-datang' : '',
        createdOfficer ? 'sinkron-pengurus' : '',
      ]
        .filter(Boolean)
        .join(', ');

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menambah Anggota Baru',
        `${newUser.name} (${newUser.memberId}${autoNotes ? ` · ${autoNotes}` : ''})`
      );
      await saveDb(db);
      res.status(201).json({
        user: toPublicUser(newUser),
        ...(generatedPassword ? { generatedPassword } : {}),
        createdDues,
        createdNotification,
        createdOfficer,
      });
    })
  );

  app.put(
    '/api/admin/users/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!resolveFreshAuthUser(req, res, db, 'staff')) return;
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target || (isHiddenSuperAdmin(target) && !isHiddenSuperAdmin(req.authUser))) {
        res.status(404).json({ error: 'Anggota tidak ditemukan.' });
        return;
      }
      if (target.role !== 'anggota' && req.authUser!.role !== 'admin') {
        res
          .status(403)
          .json({ error: 'Hanya Administrator yang dapat mengubah data akun Pengurus atau Administrator.' });
        return;
      }
      const {
        name,
        nik,
        email,
        username,
        departmentId,
        positionTitle,
        shift,
        phone,
        status,
        role,
        newPassword,
      } = (req.body || {}) as Partial<UserAccount> & { newPassword?: string };
      const prevEmail = target.email;
      const prevDeptId = target.departmentId;
      const prevStatus = target.status;
      const prevRole = target.role;

      if (email !== undefined) {
        const cleanEmail = String(email).trim().slice(0, 120);
        if (!cleanEmail || !isValidEmail(cleanEmail)) {
          res.status(400).json({ error: 'Format alamat email tidak valid.' });
          return;
        }
        const emailTaken = db.users.some(
          (u) => u.id !== target.id && u.email.toLowerCase() === cleanEmail.toLowerCase()
        );
        if (emailTaken) {
          res.status(409).json({ error: 'Alamat email sudah digunakan oleh akun lain.' });
          return;
        }
      }

      if (nik !== undefined) {
        const cleanNik = String(nik).trim().slice(0, 40);
        if (!cleanNik) {
          res.status(400).json({ error: 'NIK tidak boleh kosong.' });
          return;
        }
        const nikTaken = db.users.some(
          (u) => u.id !== target.id && u.nik.toLowerCase() === cleanNik.toLowerCase()
        );
        if (nikTaken) {
          res.status(409).json({ error: 'NIK sudah digunakan oleh akun lain.' });
          return;
        }
      }

      const prevUsername = target.username;
      let normalizedUpdatedUsername: string | undefined;
      if (username !== undefined) {
        const cleanUsername = String(username).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
        if (!cleanUsername || cleanUsername.length < 3) {
          res.status(400).json({
            error:
              'Username wajib diisi minimal 3 karakter (huruf, angka, titik, underscore, atau strip) agar akun dapat login.',
          });
          return;
        }
        if (cleanUsername === 'administrator' && !isHiddenSuperAdmin(target)) {
          res.status(400).json({ error: 'Username tersebut tidak dapat digunakan.' });
          return;
        }
        const usernameTaken = db.users.some(
          (u) => u.id !== target.id && u.username?.toLowerCase() === cleanUsername
        );
        if (usernameTaken) {
          res.status(409).json({ error: 'Username sudah digunakan oleh akun lain.' });
          return;
        }
        normalizedUpdatedUsername = cleanUsername;
      }

      if (status !== undefined) {
        const validStatuses: UserAccount['status'][] = ['aktif', 'nonaktif', 'pending'];
        if (!validStatuses.includes(status)) {
          res.status(400).json({ error: 'Status keanggotaan tidak valid.' });
          return;
        }
        if (target.id === req.authUser!.id && status === 'nonaktif') {
          res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
          return;
        }
      }

      if (role !== undefined) {
        if (req.authUser!.role !== 'admin') {
          res.status(403).json({ error: 'Hanya Administrator yang dapat mengubah peran hak akses.' });
          return;
        }
        const validRoles: UserAccount['role'][] = ['anggota', 'pengurus', 'admin'];
        if (!validRoles.includes(role)) {
          res.status(400).json({ error: 'Peran pengguna tidak valid.' });
          return;
        }
        if (target.id === req.authUser!.id && role !== 'admin') {
          res.status(400).json({ error: 'Anda tidak dapat menurunkan peran admin akun Anda sendiri.' });
          return;
        }
      }

      let passwordUpdated = false;
      if (newPassword !== undefined && String(newPassword).trim() !== '') {
        if (req.authUser!.role !== 'admin') {
          res.status(403).json({ error: 'Hanya Administrator yang dapat mereset kata sandi akun.' });
          return;
        }
        const cleanNewPass = String(newPassword);
        if (cleanNewPass.length < 8 || cleanNewPass.length > 128) {
          res.status(400).json({ error: 'Kata sandi baru harus antara 8 hingga 128 karakter.' });
          return;
        }
        target.password = hashPassword(cleanNewPass);
        passwordUpdated = true;
      }

      if (shift !== undefined && !VALID_SHIFTS.includes(shift)) {
        res.status(400).json({ error: 'Pilihan shift kerja tidak valid.' });
        return;
      }
      if (departmentId !== undefined && !db.departments.some((d) => d.id === departmentId)) {
        res.status(400).json({ error: 'Departemen tujuan tidak valid.' });
        return;
      }

      if (name !== undefined && String(name).trim()) target.name = String(name).trim().slice(0, 120);
      if (nik !== undefined && String(nik).trim()) target.nik = String(nik).trim().slice(0, 40);
      if (email !== undefined && String(email).trim()) target.email = String(email).trim().slice(0, 120);
      if (normalizedUpdatedUsername !== undefined) {
        target.username = isHiddenSuperAdmin(target) ? target.username : normalizedUpdatedUsername;
      }
      if (departmentId !== undefined) target.departmentId = departmentId;
      if (positionTitle !== undefined) {
        target.positionTitle = String(positionTitle).trim().slice(0, 120) || target.positionTitle;
      }
      if (shift !== undefined) target.shift = shift;
      if (phone !== undefined) target.phone = String(phone).trim().slice(0, 40) || '-';
      if (status !== undefined) target.status = status;
      if (role !== undefined && req.authUser!.role === 'admin') target.role = role;

      for (const off of db.officers) {
        if (off.userId === target.id) {
          off.name = target.name;
          off.memberId = target.memberId;
          if (!off.email || off.email.toLowerCase() === prevEmail.toLowerCase()) {
            off.email = target.email;
          }
          if (!off.departmentId || off.departmentId === prevDeptId) {
            off.departmentId = target.departmentId;
          }
          if (!off.photoUrl && target.avatarUrl) {
            off.photoUrl = target.avatarUrl;
          }
        }
      }

      // Sync department baseMemberCount when status or department changes
      const wasActive = prevStatus === 'aktif';
      const isNowActive = target.status === 'aktif';
      if (wasActive && !isNowActive) {
        const oldDept = db.departments.find((d) => d.id === prevDeptId);
        if (oldDept) oldDept.baseMemberCount = Math.max(0, oldDept.baseMemberCount - 1);
      } else if (!wasActive && isNowActive) {
        const newDept = db.departments.find((d) => d.id === target.departmentId);
        if (newDept) newDept.baseMemberCount += 1;
      } else if (wasActive && isNowActive && prevDeptId !== target.departmentId) {
        const oldDept = db.departments.find((d) => d.id === prevDeptId);
        const newDept = db.departments.find((d) => d.id === target.departmentId);
        if (oldDept) oldDept.baseMemberCount = Math.max(0, oldDept.baseMemberCount - 1);
        if (newDept) newDept.baseMemberCount += 1;
      }

      if (!wasActive && isNowActive) {
        const period = currentDuesPeriod();
        const hasDuesThisMonth = db.dues.some((d) => d.userId === target.id && d.period === period);
        if (!hasDuesThisMonth) {
          db.dues.unshift({
            id: uniqueId('due'),
            userId: target.id,
            memberName: target.name,
            period,
            amount: db.settings.monthlyDuesAmount,
            method: 'Potong Gaji (Payroll)',
            status: 'Menunggu Verifikasi',
          });
        }
        const hasWelcome = db.notifications.some(
          (n) =>
            n.userId === target.id &&
            (n.title === 'Keanggotaan SPM Aktif' || n.title === 'Permintaan Registrasi Anggota Disetujui')
        );
        if (!hasWelcome) {
          db.notifications.unshift({
            id: uniqueId('notif'),
            userId: target.id,
            title: 'Permintaan Registrasi Anggota Disetujui',
            message: `Selamat datang ${target.name}. Pendaftaran Anda (@${target.username || '-'} · No. KTA ${target.memberId}) telah disetujui Pengurus SPM dan kini dapat digunakan untuk login.`,
            createdAt: formatNow(),
            readBy: [],
          });
        }
      }

      if (
        passwordUpdated ||
        prevRole !== target.role ||
        prevUsername !== target.username ||
        target.status !== 'aktif'
      ) {
        bumpUserTokenVersion(target);
      }

      const changeSummary = [
        `status=${target.status}`,
        prevRole !== target.role ? `role=${prevRole}->${target.role}` : `role=${target.role}`,
        passwordUpdated ? 'reset-sandi' : '',
      ]
        .filter(Boolean)
        .join(', ');

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Akun & Hak Akses',
        `${target.name} (${target.memberId} · ${changeSummary})`
      );
      await saveDb(db);
      res.json({ user: toPublicUser(target) });
    })
  );

  app.post(
    '/api/admin/users/:id/review-registration',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const targetIdx = db.users.findIndex((u) => u.id === req.params.id);
      if (targetIdx === -1) {
        res.status(404).json({ error: 'Permintaan registrasi anggota tidak ditemukan.' });
        return;
      }
      const target = db.users[targetIdx];
      if (isHiddenSuperAdmin(target)) {
        res.status(404).json({ error: 'Permintaan registrasi anggota tidak ditemukan.' });
        return;
      }

      const { decision, reason } = (req.body || {}) as { decision?: unknown; reason?: unknown };
      if (decision !== 'approve' && decision !== 'reject') {
        res.status(400).json({ error: 'Keputusan tinjauan harus berupa persetujuan atau penolakan.' });
        return;
      }
      if (target.status !== 'pending') {
        res.status(400).json({ error: 'Hanya permintaan berstatus pending yang dapat ditinjau.' });
        return;
      }
      if (target.role !== 'anggota') {
        res.status(403).json({ error: 'Hanya permintaan pendaftar anggota yang dapat ditinjau pada antrean ini.' });
        return;
      }

      if (decision === 'approve') {
        target.status = 'aktif';
        const dept = db.departments.find((d) => d.id === target.departmentId);
        if (dept) {
          dept.baseMemberCount += 1;
        }
        const period = currentDuesPeriod();
        const hasDuesThisMonth = db.dues.some((d) => d.userId === target.id && d.period === period);
        if (!hasDuesThisMonth) {
          db.dues.unshift({
            id: uniqueId('due'),
            userId: target.id,
            memberName: target.name,
            period,
            amount: db.settings.monthlyDuesAmount,
            method: 'Potong Gaji (Payroll)',
            status: 'Menunggu Verifikasi',
          });
        }
        db.notifications.unshift({
          id: uniqueId('notif'),
          userId: target.id,
          title: 'Permintaan Registrasi Anggota Disetujui',
          message: `Selamat datang ${target.name}. Permintaan registrasi Anda (@${target.username || '-'} · No. KTA ${target.memberId}) telah diterima Pengurus SPM.`,
          createdAt: formatNow(),
          readBy: [],
        });
        appendAuditLog(
          db,
          req.authUser!.name,
          req.authUser!.role,
          'Menyetujui Permintaan Registrasi Anggota',
          `${target.name} (${target.memberId} · @${target.username || '-'})`
        );
        await saveDb(db);
        res.json({ ok: true, decision: 'approve', user: toPublicUser(target) });
        return;
      }

      const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 200) : '';
      db.users.splice(targetIdx, 1);
      invalidateUserTokens(target.id);

      for (const evt of db.events) {
        if (Array.isArray(evt.registeredUserIds)) {
          evt.registeredUserIds = evt.registeredUserIds.filter((uid) => uid !== target.id);
        }
      }
      db.notifications = db.notifications
        .filter((n) => n.userId !== target.id)
        .map((n) => ({
          ...n,
          readBy: Array.isArray(n.readBy) ? n.readBy.filter((uid) => uid !== target.id) : [],
        }));

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menolak Permintaan Registrasi Anggota',
        `${target.name} (${target.memberId} · @${target.username || '-'})${cleanReason ? ` · Alasan: ${cleanReason}` : ''}`
      );
      await saveDb(db);
      res.json({ ok: true, decision: 'reject', rejectedId: target.id });
    })
  );

  app.delete(
    '/api/admin/users/:id',
    requireAdmin,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!resolveFreshAuthUser(req, res, db, 'admin')) return;
      const targetIdx = db.users.findIndex((u) => u.id === req.params.id);
      if (targetIdx === -1) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }
      const target = db.users[targetIdx];
      if (isHiddenSuperAdmin(target)) {
        if (!isHiddenSuperAdmin(req.authUser)) {
          res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
          return;
        }
        res.status(400).json({ error: 'Akun Administrator Utama sistem tidak dapat dihapus.' });
        return;
      }
      if (target.id === req.authUser!.id) {
        res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang Anda gunakan.' });
        return;
      }

      db.users.splice(targetIdx, 1);
      invalidateUserTokens(target.id);
      db.officers = db.officers.filter((o) => o.userId !== target.id);

      if (target.status === 'aktif') {
        const dept = db.departments.find((d) => d.id === target.departmentId);
        if (dept) {
          dept.baseMemberCount = Math.max(0, dept.baseMemberCount - 1);
        }
      }

      for (const evt of db.events) {
        if (Array.isArray(evt.registeredUserIds)) {
          evt.registeredUserIds = evt.registeredUserIds.filter((uid) => uid !== target.id);
        }
      }

      db.notifications = db.notifications
        .filter((n) => n.userId !== target.id)
        .map((n) => ({
          ...n,
          readBy: Array.isArray(n.readBy) ? n.readBy.filter((uid) => uid !== target.id) : [],
        }));

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Akun Pengguna',
        `${target.name} (${target.memberId} · ${target.email})`
      );
      await saveDb(db);
      res.json({ ok: true, deletedId: target.id });
    })
  );

  app.post(
    '/api/admin/users/bulk-delete',
    requireAdmin,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!resolveFreshAuthUser(req, res, db, 'admin')) return;
      const body = req.body as { userIds?: unknown };
      if (!Array.isArray(body.userIds) || body.userIds.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu anggota untuk dihapus.' });
        return;
      }

      const uniqueIds = Array.from(
        new Set(
          body.userIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      ).slice(0, 500);

      if (uniqueIds.length === 0) {
        res.status(400).json({ error: 'Daftar ID anggota tidak valid.' });
        return;
      }

      const idSet = new Set(uniqueIds);
      let skippedSelf = false;
      const deletedIds: string[] = [];
      const deletedSet = new Set<string>();
      const remainingUsers: UserAccount[] = [];

      for (const user of db.users) {
        if (!idSet.has(user.id)) {
          remainingUsers.push(user);
          continue;
        }
        if (user.id === req.authUser!.id) {
          skippedSelf = true;
          remainingUsers.push(user);
          continue;
        }
        if (isHiddenSuperAdmin(user)) {
          remainingUsers.push(user);
          continue;
        }

        deletedIds.push(user.id);
        deletedSet.add(user.id);
        if (user.status === 'aktif') {
          const dept = db.departments.find((d) => d.id === user.departmentId);
          if (dept) {
            dept.baseMemberCount = Math.max(0, dept.baseMemberCount - 1);
          }
        }
      }

      if (deletedIds.length === 0) {
        res.status(400).json({
          error: skippedSelf
            ? 'Anda tidak dapat menghapus akun Anda sendiri.'
            : 'Tidak ada akun anggota yang dapat dihapus.',
        });
        return;
      }

      db.users = remainingUsers;
      db.officers = db.officers.filter((o) => !o.userId || !deletedSet.has(o.userId));
      for (const delId of deletedIds) {
        invalidateUserTokens(delId);
      }

      for (const evt of db.events) {
        if (Array.isArray(evt.registeredUserIds)) {
          evt.registeredUserIds = evt.registeredUserIds.filter((uid) => !deletedSet.has(uid));
        }
      }

      db.notifications = db.notifications
        .filter((n) => !deletedSet.has(n.userId))
        .map((n) => ({
          ...n,
          readBy: Array.isArray(n.readBy)
            ? n.readBy.filter((uid) => !deletedSet.has(uid))
            : [],
        }));

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Penghapusan Massal Anggota',
        `${deletedIds.length} akun anggota dihapus`
      );
      await saveDb(db);
      res.json({
        deletedCount: deletedIds.length,
        deletedIds,
        skippedSelf,
      });
    })
  );

  app.post(
    '/api/admin/users/bulk',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!resolveFreshAuthUser(req, res, db, 'staff')) return;
      const body = (req.body || {}) as {
        userIds?: unknown;
        status?: UserAccount['status'];
        departmentId?: string;
        shift?: UserAccount['shift'];
      };

      if (!Array.isArray(body.userIds) || body.userIds.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu anggota untuk diproses.' });
        return;
      }

      const uniqueIds = Array.from(
        new Set(
          body.userIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      ).slice(0, 500);

      if (uniqueIds.length === 0) {
        res.status(400).json({ error: 'Daftar ID anggota tidak valid.' });
        return;
      }

      const hasStatusUpdate = body.status !== undefined;
      const hasDeptUpdate = body.departmentId !== undefined;
      const hasShiftUpdate = body.shift !== undefined;
      if (!hasStatusUpdate && !hasDeptUpdate && !hasShiftUpdate) {
        res.status(400).json({ error: 'Tentukan status, departemen, atau shift yang ingin diterapkan.' });
        return;
      }

      if (hasStatusUpdate) {
        const validStatuses: UserAccount['status'][] = ['aktif', 'nonaktif', 'pending'];
        if (!body.status || !validStatuses.includes(body.status)) {
          res.status(400).json({ error: 'Status keanggotaan tidak valid.' });
          return;
        }
      }

      if (hasShiftUpdate) {
        if (!body.shift || !VALID_SHIFTS.includes(body.shift)) {
          res.status(400).json({ error: 'Pilihan shift kerja tidak valid.' });
          return;
        }
      }

      let targetDeptName = '';
      if (hasDeptUpdate) {
        const dept = db.departments.find((d) => d.id === body.departmentId);
        if (!dept) {
          res.status(400).json({ error: 'Departemen tujuan tidak valid.' });
          return;
        }
        targetDeptName = dept.name;
      }

      const idSet = new Set(uniqueIds);
      let updatedCount = 0;
      let skippedSelf = false;
      const updatedUsers: PublicUser[] = [];

      for (const user of db.users) {
        if (!idSet.has(user.id)) continue;
        if (isHiddenSuperAdmin(user) && !isHiddenSuperAdmin(req.authUser)) continue;
        if (user.role !== 'anggota' && req.authUser!.role !== 'admin') continue;
        if (hasStatusUpdate && body.status === 'nonaktif' && user.id === req.authUser!.id) {
          skippedSelf = true;
          continue;
        }
        const prevDeptId = user.departmentId;
        const prevStatus = user.status;
        if (hasStatusUpdate && body.status) {
          user.status = body.status;
        }
        if (hasDeptUpdate && body.departmentId) {
          user.departmentId = body.departmentId;
        }
        if (hasShiftUpdate && body.shift) {
          user.shift = body.shift;
        }
        if (user.status !== 'aktif') {
          bumpUserTokenVersion(user);
        }
        const wasActive = prevStatus === 'aktif';
        const isNowActive = user.status === 'aktif';
        if (wasActive && !isNowActive) {
          const oldDept = db.departments.find((d) => d.id === prevDeptId);
          if (oldDept) oldDept.baseMemberCount = Math.max(0, oldDept.baseMemberCount - 1);
        } else if (!wasActive && isNowActive) {
          const newDept = db.departments.find((d) => d.id === user.departmentId);
          if (newDept) newDept.baseMemberCount += 1;
        } else if (wasActive && isNowActive && prevDeptId !== user.departmentId) {
          const oldDept = db.departments.find((d) => d.id === prevDeptId);
          const newDept = db.departments.find((d) => d.id === user.departmentId);
          if (oldDept) oldDept.baseMemberCount = Math.max(0, oldDept.baseMemberCount - 1);
          if (newDept) newDept.baseMemberCount += 1;
        }
        updatedCount += 1;
        updatedUsers.push(toPublicUser(user));
      }

      if (updatedCount === 0) {
        res.status(400).json({
          error: skippedSelf
            ? 'Anda tidak dapat menonaktifkan akun Anda sendiri dalam aksi massal.'
            : 'Tidak ada anggota yang cocok untuk diperbarui.',
        });
        return;
      }

      const changes: string[] = [];
      if (hasStatusUpdate && body.status) changes.push(`status=${body.status}`);
      if (hasDeptUpdate) changes.push(`departemen=${targetDeptName}`);
      if (hasShiftUpdate && body.shift) changes.push(`shift=${body.shift}`);

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Pembaruan Massal Anggota',
        `${updatedCount} anggota (${changes.join(', ')})`
      );
      await saveDb(db);

      res.json({
        updatedCount,
        skippedSelf,
        users: updatedUsers,
      });
    })
  );

  app.post(
    '/api/admin/users/auto-sync',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const body = req.body as { action?: unknown };
      const validActions = ['verify_pending', 'generate_dues', 'fill_usernames', 'sync_all'] as const;
      type AutoSyncAction = (typeof validActions)[number];
      const action =
        typeof body.action === 'string' && validActions.includes(body.action as AutoSyncAction)
          ? (body.action as AutoSyncAction)
          : 'sync_all';

      const period = currentDuesPeriod();
      let verifiedCount = 0;
      let duesCreatedCount = 0;
      let usernamesFilledCount = 0;

      if (action === 'verify_pending' || action === 'sync_all') {
        for (const user of db.users) {
          if (isHiddenSuperAdmin(user)) continue;
          if (user.status !== 'pending') continue;
          user.status = 'aktif';
          const dept = db.departments.find((d) => d.id === user.departmentId);
          if (dept) {
            dept.baseMemberCount += 1;
          }
          verifiedCount += 1;

          const hasNotif = db.notifications.some(
            (n) => n.userId === user.id && n.title === 'Keanggotaan SPM Aktif'
          );
          if (!hasNotif) {
            db.notifications.unshift({
              id: uniqueId('notif'),
              userId: user.id,
              title: 'Keanggotaan SPM Aktif',
              message: `Selamat datang ${user.name}. Pendaftaran Anda (${user.memberId}) telah diverifikasi aktif secara otomatis.`,
              createdAt: formatNow(),
              readBy: [],
            });
          }
        }
      }

      if (action === 'fill_usernames' || action === 'sync_all') {
        for (const user of db.users) {
          if (isHiddenSuperAdmin(user)) continue;
          if (user.username && user.username.trim()) continue;
          const parts = (user.name || '')
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .trim()
            .split(/\s+/)
            .filter(Boolean);
          const baseSlug = (parts.slice(0, 2).join('.') || 'anggota').slice(0, 24);
          const safeBase = baseSlug === 'administrator' ? 'anggota.spm' : baseSlug;
          let candidate = safeBase;
          let suffix = 2;
          while (
            candidate === 'administrator' ||
            db.users.some((u) => u.id !== user.id && u.username?.toLowerCase() === candidate)
          ) {
            candidate = `${safeBase}${suffix}`;
            suffix += 1;
          }
          user.username = candidate;
          usernamesFilledCount += 1;
        }
      }

      if (action === 'generate_dues' || action === 'sync_all' || action === 'verify_pending') {
        const existingPeriodUserIds = new Set(
          db.dues.filter((d) => d.period === period).map((d) => d.userId)
        );
        for (const user of db.users) {
          if (isHiddenSuperAdmin(user)) continue;
          if (user.status !== 'aktif') continue;
          if (existingPeriodUserIds.has(user.id)) continue;
          db.dues.unshift({
            id: uniqueId('due'),
            userId: user.id,
            memberName: user.name,
            period,
            amount: db.settings.monthlyDuesAmount,
            method: 'Potong Gaji (Payroll)',
            status: 'Menunggu Verifikasi',
          });
          existingPeriodUserIds.add(user.id);
          duesCreatedCount += 1;
        }
      }

      const summaryParts = [
        verifiedCount > 0 ? `${verifiedCount} pending diverifikasi` : '',
        duesCreatedCount > 0 ? `${duesCreatedCount} iuran ${period} dibuat` : '',
        usernamesFilledCount > 0 ? `${usernamesFilledCount} username dilengkapi` : '',
      ].filter(Boolean);

      if (summaryParts.length > 0) {
        appendAuditLog(
          db,
          req.authUser!.name,
          req.authUser!.role,
          'Otomatisasi Data Anggota',
          summaryParts.join(', ')
        );
        await saveDb(db);
      }

      res.json({
        action,
        period,
        verifiedCount,
        duesCreatedCount,
        usernamesFilledCount,
      });
    })
  );

  // 2. Manajemen Pengurus
  const VALID_OFFICER_POSITIONS: SpmDatabase['officers'][number]['position'][] = [
    'Ketua',
    'Wakil Ketua',
    'Sekretaris',
    'Wakil Sekretaris',
    'Bendahara',
    'Wakil Bendahara',
    'Kepala Bidang',
    'Anggota Pengurus',
  ];

  app.post(
    '/api/admin/officers',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const body = req.body as Record<string, unknown>;
      const requestedUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
      const linkedMember = requestedUserId
        ? db.users.find((u) => u.id === requestedUserId && !isHiddenSuperAdmin(u))
        : undefined;
      if (!linkedMember) {
        res.status(400).json({
          error: 'Silakan pilih anggota yang terdaftar di Manajemen Anggota terlebih dahulu.',
        });
        return;
      }

      const cleanPosition = typeof body.position === 'string' ? body.position.trim() : '';
      if (!cleanPosition) {
        res.status(400).json({ error: 'Jabatan pengurus wajib diisi.' });
        return;
      }
      if (!VALID_OFFICER_POSITIONS.includes(cleanPosition as SpmDatabase['officers'][number]['position'])) {
        res.status(400).json({ error: 'Pilihan jabatan pengurus tidak valid.' });
        return;
      }

      const cleanEmail = (
        typeof body.email === 'string' && body.email.trim()
          ? body.email.trim()
          : linkedMember.email || 'pengurus@spmfarmasi.or.id'
      ).slice(0, 120);
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Format email pengurus tidak valid.' });
        return;
      }

      const cleanDeptId =
        typeof body.departmentId === 'string' && body.departmentId.trim()
          ? body.departmentId.trim()
          : linkedMember.departmentId || undefined;
      if (cleanDeptId && !db.departments.some((d) => d.id === cleanDeptId)) {
        res.status(400).json({ error: 'Departemen asal pengurus tidak ditemukan.' });
        return;
      }

      const cleanPhotoUrl =
        typeof body.photoUrl === 'string' && body.photoUrl.trim()
          ? body.photoUrl.trim()
          : linkedMember.avatarUrl || undefined;
      if (cleanPhotoUrl && !isSafeNewsAssetUrl(cleanPhotoUrl)) {
        res.status(400).json({ error: 'URL foto pengurus tidak valid atau tidak aman.' });
        return;
      }

      const parsedOrder = Number(body.orderIndex);
      const safeOrderIndex =
        Number.isFinite(parsedOrder) && parsedOrder >= 1
          ? Math.round(parsedOrder)
          : db.officers.length + 1;

      const officer: SpmDatabase['officers'][number] = {
        id: uniqueId('off'),
        userId: linkedMember.id,
        memberId: linkedMember.memberId,
        name: linkedMember.name,
        position: cleanPosition as SpmDatabase['officers'][number]['position'],
        division: typeof body.division === 'string' ? body.division.trim().slice(0, 120) : '',
        ...(cleanDeptId ? { departmentId: cleanDeptId } : {}),
        period:
          (typeof body.period === 'string' && body.period.trim().slice(0, 60)) ||
          db.settings.activePeriod,
        isCurrent: typeof body.isCurrent === 'boolean' ? body.isCurrent : true,
        responsibilities:
          typeof body.responsibilities === 'string' ? body.responsibilities.trim().slice(0, 1000) : '',
        ...(cleanPhotoUrl ? { photoUrl: cleanPhotoUrl } : {}),
        email: cleanEmail,
        orderIndex: safeOrderIndex,
      };
      db.officers.push(officer);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menambah Pengurus Organisasi',
        `${officer.name} (${linkedMember.memberId} · ${officer.position} · ${officer.period})`
      );
      await saveDb(db);
      res.status(201).json({ officer });
    })
  );

  app.put(
    '/api/admin/officers/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const target = db.officers.find((o) => o.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Data pengurus tidak ditemukan.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const requestedUserId =
        typeof body.userId === 'string' && body.userId.trim()
          ? body.userId.trim()
          : target.userId || '';
      const linkedMember = requestedUserId
        ? db.users.find((u) => u.id === requestedUserId && !isHiddenSuperAdmin(u))
        : undefined;
      if (!linkedMember) {
        res.status(400).json({
          error: 'Anggota yang ditautkan wajib berasal dari data Manajemen Anggota yang valid.',
        });
        return;
      }

      const cleanPosition = typeof body.position === 'string' ? body.position.trim() : target.position;
      if (!cleanPosition) {
        res.status(400).json({ error: 'Jabatan pengurus wajib diisi.' });
        return;
      }
      if (!VALID_OFFICER_POSITIONS.includes(cleanPosition as SpmDatabase['officers'][number]['position'])) {
        res.status(400).json({ error: 'Pilihan jabatan pengurus tidak valid.' });
        return;
      }

      if (body.email !== undefined) {
        const cleanEmail = (String(body.email).trim() || linkedMember.email).slice(0, 120);
        if (!cleanEmail || !isValidEmail(cleanEmail)) {
          res.status(400).json({ error: 'Format email pengurus tidak valid.' });
          return;
        }
        target.email = cleanEmail;
      } else if (!target.email) {
        target.email = linkedMember.email;
      }

      if (body.departmentId !== undefined) {
        const cleanDeptId = typeof body.departmentId === 'string' ? body.departmentId.trim() : '';
        if (cleanDeptId && !db.departments.some((d) => d.id === cleanDeptId)) {
          res.status(400).json({ error: 'Departemen asal pengurus tidak ditemukan.' });
          return;
        }
        target.departmentId = cleanDeptId || undefined;
      } else if (!target.departmentId && linkedMember.departmentId) {
        target.departmentId = linkedMember.departmentId;
      }

      if (body.photoUrl !== undefined) {
        const cleanPhotoUrl = typeof body.photoUrl === 'string' ? body.photoUrl.trim() : '';
        if (cleanPhotoUrl && !isSafeNewsAssetUrl(cleanPhotoUrl)) {
          res.status(400).json({ error: 'URL foto pengurus tidak valid atau tidak aman.' });
          return;
        }
        target.photoUrl = cleanPhotoUrl || undefined;
      }

      if (body.orderIndex !== undefined) {
        const parsedOrder = Number(body.orderIndex);
        if (!Number.isFinite(parsedOrder) || parsedOrder < 1) {
          res.status(400).json({ error: 'Urutan tampil pengurus harus minimal 1.' });
          return;
        }
        target.orderIndex = Math.round(parsedOrder);
      }

      target.userId = linkedMember.id;
      target.memberId = linkedMember.memberId;
      target.name = linkedMember.name;
      target.position = cleanPosition as SpmDatabase['officers'][number]['position'];
      if (body.division !== undefined) {
        target.division = typeof body.division === 'string' ? body.division.trim().slice(0, 120) : '';
      }
      if (body.period !== undefined && typeof body.period === 'string' && body.period.trim()) {
        target.period = body.period.trim().slice(0, 60);
      }
      if (typeof body.isCurrent === 'boolean') {
        target.isCurrent = body.isCurrent;
      }
      if (body.responsibilities !== undefined) {
        target.responsibilities =
          typeof body.responsibilities === 'string'
            ? body.responsibilities.trim().slice(0, 1000)
            : '';
      }

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Pengurus Organisasi',
        `${target.name} (${linkedMember.memberId} · ${target.position} · ${target.period})`
      );
      await saveDb(db);
      res.json({ officer: target });
    })
  );

  app.delete(
    '/api/admin/officers/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.officers.findIndex((o) => o.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Data pengurus tidak ditemukan.' });
        return;
      }
      const [removed] = db.officers.splice(idx, 1);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menghapus Pengurus', removed.name);
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  // 3. Manajemen Departemen (Tambah, Ubah, Nonaktifkan)
  const VALID_DEPARTMENT_CATEGORIES: Department['category'][] = [
    'Operasional & Produksi',
    'Kualitas & Riset',
    'Teknik & Logistik',
    'Korporat & Pendukung',
  ];
  const VALID_ASPIRATION_STATUSES: SpmDatabase['aspirations'][number]['status'][] = [
    'Baru',
    'Ditinjau',
    'Diakomodasi',
  ];
  const VALID_ASPIRATION_CATEGORIES: NonNullable<SpmDatabase['aspirations'][number]['category']>[] = [
    'K3 & Lingkungan Kerja',
    'Kesejahteraan & Fasilitas',
    'Operasional & Shift',
    'PKB & Kebijakan',
    'Lainnya',
  ];
  const VALID_ASPIRATION_PRIORITIES: NonNullable<SpmDatabase['aspirations'][number]['priority']>[] = [
    'Tinggi',
    'Normal',
    'Rendah',
  ];
  const VALID_COMPLAINT_STATUSES: SpmDatabase['complaints'][number]['status'][] = [
    'Diajukan',
    'Verifikasi',
    'Mediasi Bipartit',
    'Selesai',
  ];

  app.post(
    '/api/admin/departments',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const body = (req.body || {}) as Record<string, unknown>;
      const cleanName = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
      const cleanCode = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 20) : '';
      if (!cleanName || !cleanCode) {
        res.status(400).json({ error: 'Kode dan Nama Departemen wajib diisi.' });
        return;
      }
      if (db.departments.some((d) => d.code.toUpperCase() === cleanCode)) {
        res.status(409).json({ error: `Kode departemen "${cleanCode}" sudah digunakan.` });
        return;
      }
      const rawCount = body.baseMemberCount !== undefined ? Number(body.baseMemberCount) : 0;
      if (!Number.isFinite(rawCount) || rawCount < 0) {
        res.status(400).json({ error: 'Jumlah anggota departemen harus berupa angka non-negatif.' });
        return;
      }
      const rawCategory = typeof body.category === 'string' ? body.category.trim() : '';
      const safeCategory = VALID_DEPARTMENT_CATEGORIES.includes(rawCategory as Department['category'])
        ? (rawCategory as Department['category'])
        : 'Operasional & Produksi';
      const safePrograms = Array.isArray(body.workPrograms)
        ? body.workPrograms
            .filter((p): p is string => typeof p === 'string')
            .map((p) => p.trim().slice(0, 200))
            .filter(Boolean)
            .slice(0, 20)
        : [];
      const dept: Department = {
        id: uniqueId('dept'),
        code: cleanCode,
        name: cleanName,
        category: safeCategory,
        coordinatorName:
          (typeof body.coordinatorName === 'string' && body.coordinatorName.trim().slice(0, 120)) ||
          'Belum Ditentukan',
        coordinatorPhone:
          (typeof body.coordinatorPhone === 'string' && body.coordinatorPhone.trim().slice(0, 40)) || '-',
        representativeName:
          (typeof body.representativeName === 'string' && body.representativeName.trim().slice(0, 120)) ||
          'Belum Ditentukan',
        baseMemberCount: Math.round(rawCount),
        active: true,
        description: typeof body.description === 'string' ? body.description.trim().slice(0, 1500) : '',
        workPrograms: safePrograms,
        laborIssuesSummary:
          (typeof body.laborIssuesSummary === 'string' &&
            body.laborIssuesSummary.trim().slice(0, 1500)) ||
          'Belum ada catatan permasalahan khusus.',
      };
      db.departments.push(dept);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menambah Departemen Baru',
        `${dept.code} - ${dept.name}`
      );
      await saveDb(db);
      res.status(201).json({ department: dept });
    })
  );

  app.put(
    '/api/admin/departments/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const dept = db.departments.find((d) => d.id === req.params.id);
      if (!dept) {
        res.status(404).json({ error: 'Departemen tidak ditemukan.' });
        return;
      }
      const b = (req.body || {}) as Record<string, unknown>;
      if (b.name !== undefined) {
        const cleanName = typeof b.name === 'string' ? b.name.trim().slice(0, 120) : '';
        if (!cleanName) {
          res.status(400).json({ error: 'Nama departemen tidak boleh kosong.' });
          return;
        }
        dept.name = cleanName;
      }
      if (b.code !== undefined) {
        const cleanCode = typeof b.code === 'string' ? b.code.trim().toUpperCase().slice(0, 20) : '';
        if (!cleanCode) {
          res.status(400).json({ error: 'Kode departemen tidak boleh kosong.' });
          return;
        }
        if (db.departments.some((d) => d.id !== dept.id && d.code.toUpperCase() === cleanCode)) {
          res.status(409).json({ error: `Kode departemen "${cleanCode}" sudah digunakan unit lain.` });
          return;
        }
        dept.code = cleanCode;
      }
      if (b.baseMemberCount !== undefined) {
        const cnt = Number(b.baseMemberCount);
        if (!Number.isFinite(cnt) || cnt < 0) {
          res.status(400).json({ error: 'Jumlah anggota departemen harus berupa angka non-negatif.' });
          return;
        }
        dept.baseMemberCount = Math.round(cnt);
      }
      if (b.category !== undefined) {
        const rawCategory = typeof b.category === 'string' ? b.category.trim() : '';
        if (!VALID_DEPARTMENT_CATEGORIES.includes(rawCategory as Department['category'])) {
          res.status(400).json({ error: 'Kategori departemen tidak valid.' });
          return;
        }
        dept.category = rawCategory as Department['category'];
      }
      if (b.coordinatorName !== undefined) {
        dept.coordinatorName = String(b.coordinatorName).trim().slice(0, 120) || dept.coordinatorName;
      }
      if (b.coordinatorPhone !== undefined) {
        dept.coordinatorPhone = String(b.coordinatorPhone).trim().slice(0, 40) || '-';
      }
      if (b.representativeName !== undefined) {
        dept.representativeName =
          String(b.representativeName).trim().slice(0, 120) || dept.representativeName;
      }
      if (b.active !== undefined) dept.active = Boolean(b.active);
      if (b.description !== undefined) {
        dept.description = typeof b.description === 'string' ? b.description.trim().slice(0, 1500) : '';
      }
      if (b.laborIssuesSummary !== undefined) {
        dept.laborIssuesSummary =
          typeof b.laborIssuesSummary === 'string' ? b.laborIssuesSummary.trim().slice(0, 1500) : '';
      }
      if (Array.isArray(b.workPrograms)) {
        dept.workPrograms = b.workPrograms
          .filter((p): p is string => typeof p === 'string')
          .map((p) => p.trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 20);
      }

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Departemen',
        `${dept.name} (${dept.active ? 'Aktif' : 'Nonaktif'})`
      );
      await saveDb(db);
      res.json({ department: dept });
    })
  );

  app.delete(
    '/api/admin/departments/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.departments.findIndex((d) => d.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Departemen tidak ditemukan.' });
        return;
      }
      const dept = db.departments[idx];
      const assignedCount = db.users.filter((u) => u.departmentId === dept.id).length;
      if (assignedCount > 0) {
        res.status(409).json({
          error: `Departemen "${dept.name}" masih memiliki ${assignedCount} akun terdaftar. Pindahkan anggota atau nonaktifkan departemen terlebih dahulu.`,
        });
        return;
      }
      db.departments.splice(idx, 1);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Departemen',
        `${dept.code} - ${dept.name}`
      );
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  // 4. Manajemen Aspirasi & Pengaduan
  app.put(
    '/api/admin/aspirations/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const actor = resolveFreshAuthUser(req, res, db, 'staff');
      if (!actor) return;
      const asp = db.aspirations.find((a) => a.id === req.params.id);
      if (!asp) {
        res.status(404).json({ error: 'Aspirasi tidak ditemukan.' });
        return;
      }
      const body = (req.body || {}) as {
        status?: unknown;
        officialResponse?: unknown;
        category?: unknown;
        priority?: unknown;
        assignedOfficer?: unknown;
        targetSchedule?: unknown;
      };
      if (body.status !== undefined) {
        const cleanStatus = typeof body.status === 'string' ? body.status.trim() : '';
        if (
          !VALID_ASPIRATION_STATUSES.includes(
            cleanStatus as SpmDatabase['aspirations'][number]['status']
          )
        ) {
          res.status(400).json({ error: 'Status tindak lanjut aspirasi tidak valid.' });
          return;
        }
        asp.status = cleanStatus as SpmDatabase['aspirations'][number]['status'];
      }
      if (body.category !== undefined) {
        const cleanCat = typeof body.category === 'string' ? body.category.trim() : '';
        if (cleanCat) {
          if (
            !VALID_ASPIRATION_CATEGORIES.includes(
              cleanCat as NonNullable<SpmDatabase['aspirations'][number]['category']>
            )
          ) {
            res.status(400).json({ error: 'Kategori aspirasi tidak valid.' });
            return;
          }
          asp.category = cleanCat as NonNullable<SpmDatabase['aspirations'][number]['category']>;
        } else {
          delete asp.category;
        }
      }
      if (body.priority !== undefined) {
        const cleanPriority = typeof body.priority === 'string' ? body.priority.trim() : '';
        if (cleanPriority) {
          if (
            !VALID_ASPIRATION_PRIORITIES.includes(
              cleanPriority as NonNullable<SpmDatabase['aspirations'][number]['priority']>
            )
          ) {
            res.status(400).json({ error: 'Prioritas aspirasi tidak valid.' });
            return;
          }
          asp.priority = cleanPriority as NonNullable<SpmDatabase['aspirations'][number]['priority']>;
        } else {
          delete asp.priority;
        }
      }
      if (body.assignedOfficer !== undefined) {
        const cleanOfficer =
          typeof body.assignedOfficer === 'string' ? body.assignedOfficer.trim().slice(0, 120) : '';
        asp.assignedOfficer = cleanOfficer;
      }
      if (body.targetSchedule !== undefined) {
        const cleanSchedule =
          typeof body.targetSchedule === 'string' ? body.targetSchedule.trim().slice(0, 160) : '';
        asp.targetSchedule = cleanSchedule;
      }
      if (body.officialResponse !== undefined) {
        asp.officialResponse =
          typeof body.officialResponse === 'string' ? body.officialResponse.trim().slice(0, 3000) : '';
      }
      if (asp.status !== 'Baru' || (asp.officialResponse && asp.officialResponse.trim().length > 0)) {
        asp.respondedBy = actor.name;
        asp.respondedAt = todayIso();
      } else {
        delete asp.respondedBy;
        delete asp.respondedAt;
      }

      if (asp.userId) {
        db.notifications.unshift({
          id: uniqueId('not'),
          userId: asp.userId,
          title: `Pembaruan Aspirasi ${asp.departmentName}`,
          message: `Aspirasi "${asp.title}" berstatus ${asp.status}${asp.officialResponse ? ' dengan tanggapan resmi pengurus' : ''}.`,
          createdAt: formatNow().slice(0, 16),
          readBy: [],
        });
      }

      appendAuditLog(
        db,
        actor.name,
        actor.role,
        'Menanggapi Aspirasi',
        `${asp.title} → ${asp.status}`
      );
      await saveDb(db);
      res.json({ aspiration: asp });
    })
  );

  app.delete(
    '/api/admin/aspirations/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.aspirations.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Aspirasi tidak ditemukan.' });
        return;
      }
      const [removed] = db.aspirations.splice(idx, 1);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menghapus Aspirasi', removed.title);
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  app.put(
    '/api/admin/complaints/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const cmp = db.complaints.find((c) => c.id === req.params.id);
      if (!cmp) {
        res.status(404).json({ error: 'Pengaduan tidak ditemukan.' });
        return;
      }
      const body = (req.body || {}) as {
        status?: unknown;
        assignedOfficer?: unknown;
        resolutionNotes?: unknown;
      };
      if (body.status !== undefined) {
        const cleanStatus = typeof body.status === 'string' ? body.status.trim() : '';
        if (
          !VALID_COMPLAINT_STATUSES.includes(
            cleanStatus as SpmDatabase['complaints'][number]['status']
          )
        ) {
          res.status(400).json({ error: 'Status penanganan pengaduan tidak valid.' });
          return;
        }
        cmp.status = cleanStatus as SpmDatabase['complaints'][number]['status'];
        if (cmp.status === 'Selesai') {
          cmp.resolvedAt = cmp.resolvedAt || todayJakartaIso();
        } else {
          cmp.resolvedAt = undefined;
        }
      }
      if (body.assignedOfficer !== undefined) {
        cmp.assignedOfficer =
          typeof body.assignedOfficer === 'string' ? body.assignedOfficer.trim().slice(0, 120) : '';
      }
      if (body.resolutionNotes !== undefined) {
        cmp.resolutionNotes =
          typeof body.resolutionNotes === 'string' ? body.resolutionNotes.trim().slice(0, 3000) : '';
      }
      db.notifications.unshift({
        id: uniqueId('not'),
        userId: cmp.userId,
        title: `Pembaruan Kasus ${cmp.ticketNumber}`,
        message: `Status pengaduan "${cmp.subject}" diperbarui menjadi ${cmp.status}.`,
        createdAt: formatNow().slice(0, 16),
        readBy: [],
      });
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memproses Pengaduan',
        `${cmp.ticketNumber} → ${cmp.status}`
      );
      await saveDb(db);
      res.json({ complaint: cmp });
    })
  );

  const VALID_CONSULTATION_STATUSES: SpmDatabase['consultations'][number]['status'][] = [
    'Menunggu Balasan',
    'Aktif',
    'Ditutup',
  ];

  app.put(
    '/api/admin/consultations/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const con = db.consultations.find((c) => c.id === req.params.id);
      if (!con) {
        res.status(404).json({ error: 'Sesi konsultasi tidak ditemukan.' });
        return;
      }
      const { status } = (req.body || {}) as { status?: unknown };
      const cleanStatus = typeof status === 'string' ? status.trim() : '';
      if (
        !VALID_CONSULTATION_STATUSES.includes(
          cleanStatus as SpmDatabase['consultations'][number]['status']
        )
      ) {
        res.status(400).json({ error: 'Status sesi konsultasi tidak valid.' });
        return;
      }
      con.status = cleanStatus as SpmDatabase['consultations'][number]['status'];
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mengubah Status Konsultasi',
        `${con.topic} → ${con.status}`
      );
      await saveDb(db);
      res.json({ consultation: con });
    })
  );

  // 5. Manajemen Voting, Kegiatan, Dokumen, Berita, Pengumuman
  app.post(
    '/api/admin/polls',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const {
        title,
        description,
        deadline,
        options,
        category,
        targetDepartmentId,
        quorumTarget,
        anonymous,
        allowChangeVote,
      } = (req.body || {}) as {
        title?: string;
        description?: string;
        deadline?: string;
        options?: string[];
        category?: PollCategory;
        targetDepartmentId?: string;
        quorumTarget?: number;
        anonymous?: boolean;
        allowChangeVote?: boolean;
      };
      const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 200) : '';
      const rawOptions = Array.isArray(options)
        ? options
            .map((lbl) => String(lbl).trim().slice(0, 200))
            .filter(Boolean)
            .slice(0, 20)
        : [];
      const seenLabels = new Set<string>();
      for (const lbl of rawOptions) {
        const key = lbl.toLowerCase();
        if (seenLabels.has(key)) {
          res.status(400).json({ error: `Opsi pilihan "${lbl}" duplikat. Setiap opsi voting harus unik.` });
          return;
        }
        seenLabels.add(key);
      }

      if (!cleanTitle || rawOptions.length < 2) {
        res
          .status(400)
          .json({ error: 'Judul dan minimal 2 opsi pilihan voting yang unik wajib diisi.' });
        return;
      }

      if (deadline !== undefined && (typeof deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(deadline))) {
        res.status(400).json({ error: 'Format batas waktu voting harus YYYY-MM-DD.' });
        return;
      }

      const safeDeptId =
        targetDepartmentId &&
        targetDepartmentId !== 'all' &&
        db.departments.some((d) => d.id === targetDepartmentId)
          ? targetDepartmentId
          : 'all';
      const safeCategory =
        category && VALID_POLL_CATEGORIES.includes(category) ? category : 'Umum';
      const parsedQuorum = Number(quorumTarget);
      const safeQuorum =
        Number.isFinite(parsedQuorum) && parsedQuorum >= 0 ? Math.min(50000, Math.round(parsedQuorum)) : 0;

      const pollId = uniqueId('poll');
      const optBase = uniqueId('opt');
      const poll: Poll = {
        id: pollId,
        title: cleanTitle,
        description: typeof description === 'string' ? description.trim().slice(0, 2000) : '',
        category: safeCategory,
        deadline:
          typeof deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(deadline)
            ? deadline
            : todayIso(),
        active: true,
        targetDepartmentId: safeDeptId,
        quorumTarget: safeQuorum,
        anonymous: anonymous !== false,
        allowChangeVote: Boolean(allowChangeVote),
        createdAt: todayIso(),
        createdBy: req.authUser!.name,
        options: rawOptions.map((lbl, idx) => ({
          id: `${optBase}-${idx}`,
          label: lbl,
          votes: 0,
        })),
        votedUserIds: [],
      };
      db.polls.unshift(poll);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Membuat Voting Baru', cleanTitle);
      await saveDb(db);
      res.status(201).json({ poll: sanitizePollForAdmin(poll) });
    })
  );

  app.put(
    '/api/admin/polls/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const poll = db.polls.find((p) => p.id === req.params.id);
      if (!poll) {
        res.status(404).json({ error: 'Polling tidak ditemukan.' });
        return;
      }

      const b = (req.body || {}) as {
        active?: unknown;
        title?: unknown;
        description?: unknown;
        deadline?: unknown;
        category?: PollCategory;
        targetDepartmentId?: unknown;
        quorumTarget?: unknown;
        anonymous?: unknown;
        allowChangeVote?: unknown;
        options?: Array<{ id?: string; label?: string }>;
      };

      if (b.title !== undefined) {
        const cleanTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : '';
        if (!cleanTitle) {
          res.status(400).json({ error: 'Judul voting tidak boleh kosong.' });
          return;
        }
        poll.title = cleanTitle;
      }
      if (b.description !== undefined) {
        poll.description =
          typeof b.description === 'string' ? b.description.trim().slice(0, 2000) : '';
      }
      if (b.deadline !== undefined) {
        if (typeof b.deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.deadline)) {
          res.status(400).json({ error: 'Format batas waktu voting harus YYYY-MM-DD.' });
          return;
        }
        poll.deadline = b.deadline;
      }
      if (b.category !== undefined && VALID_POLL_CATEGORIES.includes(b.category)) {
        poll.category = b.category;
      }
      if (b.targetDepartmentId !== undefined) {
        const rawDept = String(b.targetDepartmentId);
        poll.targetDepartmentId =
          rawDept !== 'all' && db.departments.some((d) => d.id === rawDept) ? rawDept : 'all';
      }
      if (b.quorumTarget !== undefined) {
        const q = Number(b.quorumTarget);
        if (!Number.isFinite(q) || q < 0 || q > 50000) {
          res.status(400).json({ error: 'Target kuorum suara harus antara 0 hingga 50.000.' });
          return;
        }
        poll.quorumTarget = Math.round(q);
      }
      if (typeof b.anonymous === 'boolean') {
        poll.anonymous = b.anonymous;
      }
      if (typeof b.allowChangeVote === 'boolean') {
        poll.allowChangeVote = b.allowChangeVote;
      }
      if (Array.isArray(b.options)) {
        const optBase = uniqueId('opt');
        const cleaned = b.options
          .map((item, idx) => ({
            id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : `${optBase}-${idx}`,
            label: typeof item?.label === 'string' ? item.label.trim().slice(0, 200) : '',
          }))
          .filter((item) => item.label.length > 0)
          .slice(0, 20);
        if (cleaned.length < 2) {
          res.status(400).json({ error: 'Minimal harus terdapat 2 opsi pilihan voting.' });
          return;
        }
        const seenLabels = new Set<string>();
        for (const item of cleaned) {
          const key = item.label.toLowerCase();
          if (seenLabels.has(key)) {
            res.status(400).json({ error: `Opsi pilihan "${item.label}" duplikat. Setiap opsi voting harus unik.` });
            return;
          }
          seenLabels.add(key);
        }
        const existingMap = new Map(poll.options.map((o) => [o.id, o]));
        const hasAnyVotes = poll.options.some((o) => o.votes > 0);
        if (hasAnyVotes) {
          // Preserve existing vote counts on retained options; disallow deleting an option that already has votes
          const retainedIds = new Set(cleaned.map((c) => c.id));
          const deletedVotedOption = poll.options.find(
            (o) => o.votes > 0 && !retainedIds.has(o.id)
          );
          if (deletedVotedOption) {
            res.status(409).json({
              error: `Opsi "${deletedVotedOption.label}" sudah memiliki ${deletedVotedOption.votes} suara dan tidak dapat dihapus. Anda masih dapat mengubah teks labelnya atau mereset suara terlebih dahulu.`,
            });
            return;
          }
        }
        poll.options = cleaned.map((item) => ({
          id: item.id,
          label: item.label,
          votes: existingMap.get(item.id)?.votes ?? 0,
        }));
      }

      if (b.active !== undefined) {
        poll.active = Boolean(b.active);
      }

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        b.title !== undefined || b.options !== undefined || b.deadline !== undefined
          ? 'Memperbarui Detail Voting'
          : 'Mengubah Status Voting',
        `${poll.title} (${poll.active ? 'Aktif' : 'Ditutup'})`
      );
      await saveDb(db);
      res.json({ poll: sanitizePollForAdmin(poll) });
    })
  );

  app.post(
    '/api/admin/polls/:id/reset',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const poll = db.polls.find((p) => p.id === req.params.id);
      if (!poll) {
        res.status(404).json({ error: 'Polling tidak ditemukan.' });
        return;
      }
      poll.options = poll.options.map((opt) => ({ ...opt, votes: 0 }));
      poll.votedUserIds = [];
      poll.voteSelections = {};
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mereset Perolehan Suara Voting',
        poll.title
      );
      await saveDb(db);
      res.json({ poll: sanitizePollForAdmin(poll) });
    })
  );

  app.delete(
    '/api/admin/polls/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.polls.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Polling tidak ditemukan.' });
        return;
      }
      const [removed] = db.polls.splice(idx, 1);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Voting',
        removed.title
      );
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  const VALID_EVENT_CATEGORIES: EventCategory[] = [
    'Rapat Anggota',
    'Rapat Pengurus',
    'Musyawarah',
    'Pendidikan dan Pelatihan',
    'Kegiatan Sosial',
    'Aksi Organisasi',
  ];
  const VALID_NEWS_CATEGORIES: NewsCategory[] = [
    'Berita Organisasi',
    'Informasi Ketenagakerjaan',
    'Peraturan Perusahaan',
    'Informasi Perundingan',
    'Hasil Rapat',
    'Informasi Kebijakan Perusahaan',
    'Artikel Edukasi Pekerja',
    'Dokumentasi Kegiatan',
  ];

  const VALID_EVENT_MODES: EventExecutionMode[] = ['Tatap Muka', 'Online', 'Hybrid'];

  function sanitizeWebLink(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim().slice(0, 1024);
    if (!trimmed) return undefined;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return undefined;
  }

  function sanitizeAgendaPoints(raw: unknown): string[] | undefined {
    if (!Array.isArray(raw)) return undefined;
    const cleaned = raw
      .map((item) => (typeof item === 'string' ? item.trim().slice(0, 200) : ''))
      .filter(Boolean)
      .slice(0, 20);
    return cleaned.length > 0 ? cleaned : undefined;
  }

  app.post(
    '/api/admin/events',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const b = (req.body || {}) as Record<string, unknown>;
      const cleanTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 160) : '';
      const cleanDate = typeof b.date === 'string' ? b.date.trim() : '';
      if (!cleanTitle || !cleanDate) {
        res.status(400).json({ error: 'Judul dan tanggal kegiatan wajib diisi.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        res.status(400).json({ error: 'Format tanggal kegiatan harus YYYY-MM-DD.' });
        return;
      }
      const rawCategory = typeof b.category === 'string' ? b.category.trim() : '';
      const safeCategory = VALID_EVENT_CATEGORIES.includes(rawCategory as EventCategory)
        ? (rawCategory as EventCategory)
        : 'Rapat Anggota';
      const rawMode = typeof b.mode === 'string' ? b.mode.trim() : '';
      const safeMode: EventExecutionMode = VALID_EVENT_MODES.includes(rawMode as EventExecutionMode)
        ? (rawMode as EventExecutionMode)
        : 'Tatap Muka';
      const safeMeetingLink = sanitizeWebLink(b.meetingLink);
      if (typeof b.meetingLink === 'string' && b.meetingLink.trim() && !safeMeetingLink) {
        res.status(400).json({ error: 'Tautan rapat online harus diawali https:// atau http://.' });
        return;
      }
      const rawRegDeadline = typeof b.registrationDeadline === 'string' ? b.registrationDeadline.trim() : '';
      if (rawRegDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(rawRegDeadline)) {
        res.status(400).json({ error: 'Format batas pendaftaran harus YYYY-MM-DD.' });
        return;
      }
      if (rawRegDeadline && rawRegDeadline > cleanDate) {
        res.status(400).json({ error: 'Batas pendaftaran tidak boleh melewati tanggal pelaksanaan kegiatan.' });
        return;
      }
      const safeOrganizer =
        typeof b.organizer === 'string' && b.organizer.trim() ? b.organizer.trim().slice(0, 140) : undefined;
      const safeSpeaker =
        typeof b.speaker === 'string' && b.speaker.trim() ? b.speaker.trim().slice(0, 140) : undefined;
      const safeTargetScope =
        typeof b.targetScope === 'string' && b.targetScope.trim() ? b.targetScope.trim().slice(0, 140) : undefined;
      const safeAgendaPoints = sanitizeAgendaPoints(b.agendaPoints);
      const safeNotes =
        typeof b.notes === 'string' && b.notes.trim() ? b.notes.trim().slice(0, 500) : undefined;
      const safeQuota = Math.max(1, Math.min(10000, Math.round(Number(b.quota) || 100)));
      const evt: SpmDatabase['events'][number] = {
        id: uniqueId('evt'),
        title: cleanTitle,
        category: safeCategory,
        date: cleanDate,
        time: (typeof b.time === 'string' && b.time.trim().slice(0, 60)) || '09:00 – 12:00 WIB',
        location: (typeof b.location === 'string' && b.location.trim().slice(0, 140)) || 'Sekretariat SPM',
        description: typeof b.description === 'string' ? b.description.trim().slice(0, 3000) : '',
        quota: safeQuota,
        mode: safeMode,
        ...(safeMeetingLink ? { meetingLink: safeMeetingLink } : {}),
        ...(safeOrganizer ? { organizer: safeOrganizer } : {}),
        ...(safeSpeaker ? { speaker: safeSpeaker } : {}),
        ...(safeTargetScope ? { targetScope: safeTargetScope } : {}),
        ...(rawRegDeadline ? { registrationDeadline: rawRegDeadline } : {}),
        ...(safeAgendaPoints ? { agendaPoints: safeAgendaPoints } : {}),
        ...(safeNotes ? { notes: safeNotes } : {}),
        registeredUserIds: [],
        registeredGuests: [],
        status: 'terbuka' as const,
      };
      db.events.unshift(evt);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Membuat Agenda Kegiatan', evt.title);
      await saveDb(db);
      res.status(201).json({ event: evt });
    })
  );

  app.put(
    '/api/admin/events/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const evt = db.events.find((e) => e.id === req.params.id);
      if (!evt) {
        res.status(404).json({ error: 'Agenda kegiatan tidak ditemukan.' });
        return;
      }
      const b = (req.body || {}) as Record<string, unknown>;
      if (b.title !== undefined) {
        const cleanTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 160) : '';
        if (!cleanTitle) {
          res.status(400).json({ error: 'Judul kegiatan tidak boleh kosong.' });
          return;
        }
        evt.title = cleanTitle;
      }
      if (b.date !== undefined) {
        const cleanDate = typeof b.date === 'string' ? b.date.trim() : '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
          res.status(400).json({ error: 'Format tanggal kegiatan harus YYYY-MM-DD.' });
          return;
        }
        evt.date = cleanDate;
      }
      if (b.category !== undefined) {
        const rawCategory = typeof b.category === 'string' ? b.category.trim() : '';
        if (!VALID_EVENT_CATEGORIES.includes(rawCategory as EventCategory)) {
          res.status(400).json({ error: 'Kategori kegiatan tidak valid.' });
          return;
        }
        evt.category = rawCategory as EventCategory;
      }
      if (b.time !== undefined && typeof b.time === 'string') {
        evt.time = b.time.trim().slice(0, 60) || evt.time;
      }
      if (b.location !== undefined && typeof b.location === 'string') {
        evt.location = b.location.trim().slice(0, 140) || evt.location;
      }
      if (b.description !== undefined && typeof b.description === 'string') {
        evt.description = b.description.trim().slice(0, 3000);
      }
      if (b.mode !== undefined) {
        const rawMode = typeof b.mode === 'string' ? b.mode.trim() : '';
        if (VALID_EVENT_MODES.includes(rawMode as EventExecutionMode)) {
          evt.mode = rawMode as EventExecutionMode;
        }
      }
      if (b.meetingLink !== undefined) {
        if (typeof b.meetingLink === 'string' && b.meetingLink.trim()) {
          const safeLink = sanitizeWebLink(b.meetingLink);
          if (!safeLink) {
            res.status(400).json({ error: 'Tautan rapat online harus diawali https:// atau http://.' });
            return;
          }
          evt.meetingLink = safeLink;
        } else {
          evt.meetingLink = undefined;
        }
      }
      if (b.organizer !== undefined) {
        evt.organizer =
          typeof b.organizer === 'string' && b.organizer.trim() ? b.organizer.trim().slice(0, 140) : undefined;
      }
      if (b.speaker !== undefined) {
        evt.speaker =
          typeof b.speaker === 'string' && b.speaker.trim() ? b.speaker.trim().slice(0, 140) : undefined;
      }
      if (b.targetScope !== undefined) {
        evt.targetScope =
          typeof b.targetScope === 'string' && b.targetScope.trim() ? b.targetScope.trim().slice(0, 140) : undefined;
      }
      if (b.registrationDeadline !== undefined) {
        const rawDl = typeof b.registrationDeadline === 'string' ? b.registrationDeadline.trim() : '';
        if (rawDl && !/^\d{4}-\d{2}-\d{2}$/.test(rawDl)) {
          res.status(400).json({ error: 'Format batas pendaftaran harus YYYY-MM-DD.' });
          return;
        }
        evt.registrationDeadline = rawDl || undefined;
      }
      if (evt.registrationDeadline && evt.registrationDeadline > evt.date) {
        res.status(400).json({ error: 'Batas pendaftaran tidak boleh melewati tanggal pelaksanaan kegiatan.' });
        return;
      }
      if (b.agendaPoints !== undefined) {
        evt.agendaPoints = sanitizeAgendaPoints(b.agendaPoints);
      }
      if (b.notes !== undefined) {
        evt.notes =
          typeof b.notes === 'string' && b.notes.trim() ? b.notes.trim().slice(0, 500) : undefined;
      }
      const totalRegistered = evt.registeredUserIds.length + evt.registeredGuests.length;
      if (b.quota !== undefined) {
        const parsedQuota = Math.round(Number(b.quota));
        if (!Number.isFinite(parsedQuota) || parsedQuota < 1 || parsedQuota > 10000) {
          res.status(400).json({ error: 'Kuota peserta harus antara 1 hingga 10.000.' });
          return;
        }
        if (parsedQuota < totalRegistered) {
          res.status(400).json({
            error: `Kuota tidak boleh kurang dari jumlah peserta yang sudah terdaftar (${totalRegistered}).`,
          });
          return;
        }
        evt.quota = parsedQuota;
      }
      if (b.status !== undefined) {
        const rawStatus = typeof b.status === 'string' ? b.status.trim() : '';
        if (rawStatus !== 'terbuka' && rawStatus !== 'penuh' && rawStatus !== 'selesai') {
          res.status(400).json({ error: 'Status kegiatan tidak valid.' });
          return;
        }
        evt.status = rawStatus;
      }
      if (evt.status !== 'selesai') {
        evt.status = totalRegistered >= evt.quota ? 'penuh' : evt.status === 'penuh' ? 'terbuka' : evt.status;
      }
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Agenda Kegiatan',
        `${evt.title} (${evt.status})`
      );
      await saveDb(db);
      res.json({ event: evt });
    })
  );

  app.delete(
    '/api/admin/events/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.events.findIndex((e) => e.id === req.params.id);
      if (idx !== -1) {
        const [rem] = db.events.splice(idx, 1);
        appendAuditLog(
          db,
          req.authUser!.name,
          req.authUser!.role,
          'Menghapus Agenda Kegiatan',
          rem.title
        );
        await saveDb(db);
      }
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/admin/news',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const b = (req.body || {}) as Partial<NewsArticle>;
      const title = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : '';
      const content = typeof b.content === 'string' ? b.content.trim().slice(0, 20000) : '';
      if (!title || !content) {
        res.status(400).json({ error: 'Judul dan isi berita wajib diisi.' });
        return;
      }

      const safeCategory =
        b.category && VALID_NEWS_CATEGORIES.includes(b.category)
          ? b.category
          : 'Berita Organisasi';

      const galleryUrls = Array.isArray(b.galleryUrls)
        ? b.galleryUrls.filter((u): u is string => isSafeNewsAssetUrl(u)).slice(0, 6)
        : [];
      const attachments = sanitizeNewsAttachments(b.attachments);
      const tags = Array.isArray(b.tags)
        ? b.tags
            .map((t) => String(t).trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 8)
        : [];

      const article: NewsArticle = {
        id: uniqueId('news'),
        title,
        category: safeCategory,
        summary:
          typeof b.summary === 'string' && b.summary.trim()
            ? b.summary.trim().slice(0, 500)
            : content.slice(0, 140) + '...',
        content,
        author:
          typeof b.author === 'string' && b.author.trim()
            ? b.author.trim().slice(0, 120)
            : req.authUser!.name,
        publishedAt:
          typeof b.publishedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.publishedAt)
            ? b.publishedAt
            : todayIso(),
        readTime: `${Math.max(2, Math.ceil(content.length / 600))} mnt baca`,
        imageUrl: isSafeNewsAssetUrl(b.imageUrl) ? b.imageUrl.trim() : undefined,
        imageCaption:
          typeof b.imageCaption === 'string' && b.imageCaption.trim()
            ? b.imageCaption.trim().slice(0, 200)
            : undefined,
        galleryUrls: galleryUrls.length > 0 ? galleryUrls : undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        location:
          typeof b.location === 'string' && b.location.trim()
            ? b.location.trim().slice(0, 120)
            : undefined,
        departmentScope:
          typeof b.departmentScope === 'string' && b.departmentScope.trim()
            ? b.departmentScope.trim().slice(0, 120)
            : undefined,
        sourceName:
          typeof b.sourceName === 'string' && b.sourceName.trim()
            ? b.sourceName.trim().slice(0, 120)
            : undefined,
        tags: tags.length > 0 ? tags : undefined,
        featured: Boolean(b.featured),
        status: b.status === 'draft' ? 'draft' : 'published',
      };

      db.news.unshift(article);
      registerMediaFromArticle(db, article, req.authUser!.name);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menerbitkan Berita', article.title);
      await saveDb(db);
      res.status(201).json({ article });
    })
  );

  app.put(
    '/api/admin/news/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.news.findIndex((n) => n.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Artikel berita tidak ditemukan.' });
        return;
      }

      const existing = db.news[idx];
      const b = (req.body || {}) as Partial<NewsArticle>;
      const title = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : existing.title;
      const content = typeof b.content === 'string' ? b.content.trim().slice(0, 20000) : existing.content;
      if (!title || !content) {
        res.status(400).json({ error: 'Judul dan isi berita wajib diisi.' });
        return;
      }

      const safeCategory =
        b.category && VALID_NEWS_CATEGORIES.includes(b.category) ? b.category : existing.category;

      const nextGallery =
        b.galleryUrls !== undefined
          ? Array.isArray(b.galleryUrls)
            ? b.galleryUrls.filter((u): u is string => isSafeNewsAssetUrl(u)).slice(0, 6)
            : []
          : existing.galleryUrls || [];
      const nextAttachments =
        b.attachments !== undefined
          ? sanitizeNewsAttachments(b.attachments)
          : existing.attachments || [];
      const nextTags =
        b.tags !== undefined
          ? Array.isArray(b.tags)
            ? b.tags
                .map((t) => String(t).trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 8)
            : []
          : existing.tags || [];

      const updated: NewsArticle = {
        ...existing,
        title,
        category: safeCategory,
        summary:
          b.summary !== undefined
            ? typeof b.summary === 'string' && b.summary.trim()
              ? b.summary.trim().slice(0, 500)
              : content.slice(0, 140) + '...'
            : existing.summary,
        content,
        author:
          typeof b.author === 'string' && b.author.trim()
            ? b.author.trim().slice(0, 120)
            : existing.author,
        publishedAt:
          typeof b.publishedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.publishedAt)
            ? b.publishedAt
            : existing.publishedAt,
        readTime: `${Math.max(2, Math.ceil(content.length / 600))} mnt baca`,
        imageUrl:
          b.imageUrl !== undefined
            ? isSafeNewsAssetUrl(b.imageUrl)
              ? b.imageUrl.trim()
              : undefined
            : existing.imageUrl,
        imageCaption:
          b.imageCaption !== undefined
            ? typeof b.imageCaption === 'string' && b.imageCaption.trim()
              ? b.imageCaption.trim().slice(0, 200)
              : undefined
            : existing.imageCaption,
        galleryUrls: nextGallery.length > 0 ? nextGallery : undefined,
        attachments: nextAttachments.length > 0 ? nextAttachments : undefined,
        location:
          b.location !== undefined
            ? typeof b.location === 'string' && b.location.trim()
              ? b.location.trim().slice(0, 120)
              : undefined
            : existing.location,
        departmentScope:
          b.departmentScope !== undefined
            ? typeof b.departmentScope === 'string' && b.departmentScope.trim()
              ? b.departmentScope.trim().slice(0, 120)
              : undefined
            : existing.departmentScope,
        sourceName:
          b.sourceName !== undefined
            ? typeof b.sourceName === 'string' && b.sourceName.trim()
              ? b.sourceName.trim().slice(0, 120)
              : undefined
            : existing.sourceName,
        tags: nextTags.length > 0 ? nextTags : undefined,
        featured: b.featured !== undefined ? Boolean(b.featured) : existing.featured,
        status:
          b.status === 'draft'
            ? 'draft'
            : b.status === 'published'
              ? 'published'
              : existing.status || 'published',
      };

      db.news[idx] = updated;
      registerMediaFromArticle(db, updated, req.authUser!.name);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Berita',
        updated.title
      );
      await saveDb(db);
      res.json({ article: updated });
    })
  );

  app.delete(
    '/api/admin/news/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.news.findIndex((n) => n.id === req.params.id);
      if (idx !== -1) {
        const [rem] = db.news.splice(idx, 1);
        appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menghapus Berita', rem.title);
        await saveDb(db);
      }
      res.json({ ok: true });
    })
  );

  const VALID_ANNOUNCEMENT_CATEGORIES: AnnouncementCategory[] = [
    'Umum',
    'Perundingan & PKB',
    'K3 & Operasional',
    'Kesejahteraan & Iuran',
    'Keanggotaan',
    'Darurat / Penting',
  ];

  function buildAnnouncementLetterNo(db: SpmDatabase, dateStr: string): string {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayIso();
    const year = iso.slice(0, 4);
    const month = iso.slice(5, 7);
    const existing = new Set(
      db.announcements.map((a) => (a.letterNumber || '').toUpperCase()).filter(Boolean)
    );
    let seq = 1;
    let candidate = `ED-SPM/${year}/${month}/${String(seq).padStart(3, '0')}`;
    while (existing.has(candidate.toUpperCase())) {
      seq += 1;
      candidate = `ED-SPM/${year}/${month}/${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  }

  app.post(
    '/api/admin/announcements',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const b = (req.body || {}) as Record<string, unknown>;
      const cleanTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 180) : '';
      const cleanContent = typeof b.content === 'string' ? b.content.trim().slice(0, 4000) : '';
      if (!cleanTitle || !cleanContent) {
        res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
        return;
      }
      const rawCategory = typeof b.category === 'string' ? b.category.trim() : '';
      const safeCategory: AnnouncementCategory = VALID_ANNOUNCEMENT_CATEGORIES.includes(
        rawCategory as AnnouncementCategory
      )
        ? (rawCategory as AnnouncementCategory)
        : 'Umum';
      const publishedAt = todayIso();
      const cleanLetterNo =
        typeof b.letterNumber === 'string' && b.letterNumber.trim()
          ? b.letterNumber.trim().slice(0, 60)
          : buildAnnouncementLetterNo(db, publishedAt);
      const cleanTarget =
        typeof b.targetAudience === 'string' && b.targetAudience.trim()
          ? b.targetAudience.trim().slice(0, 140)
          : 'Seluruh Anggota & Karyawan';
      const cleanIssuer =
        typeof b.issuerName === 'string' && b.issuerName.trim()
          ? b.issuerName.trim().slice(0, 140)
          : req.authUser!.name;
      const rawValidUntil = typeof b.validUntil === 'string' ? b.validUntil.trim() : '';
      if (rawValidUntil && !/^\d{4}-\d{2}-\d{2}$/.test(rawValidUntil)) {
        res.status(400).json({ error: 'Format tanggal berlaku hingga harus YYYY-MM-DD.' });
        return;
      }
      const cleanSummary =
        typeof b.summary === 'string' && b.summary.trim() ? b.summary.trim().slice(0, 260) : undefined;
      const cleanAttachmentLabel =
        typeof b.attachmentLabel === 'string' && b.attachmentLabel.trim()
          ? b.attachmentLabel.trim().slice(0, 120)
          : undefined;
      const safeAttachmentUrl = sanitizeWebLink(b.attachmentUrl);
      if (typeof b.attachmentUrl === 'string' && b.attachmentUrl.trim() && !safeAttachmentUrl) {
        res.status(400).json({ error: 'URL lampiran harus diawali https://, http://, atau /.' });
        return;
      }

      const ann: SpmDatabase['announcements'][number] = {
        id: uniqueId('ann'),
        title: cleanTitle,
        content: cleanContent,
        priority: b.priority === 'penting' ? ('penting' as const) : ('reguler' as const),
        category: safeCategory,
        letterNumber: cleanLetterNo,
        targetAudience: cleanTarget,
        issuerName: cleanIssuer,
        ...(rawValidUntil ? { validUntil: rawValidUntil } : {}),
        ...(cleanSummary ? { summary: cleanSummary } : {}),
        ...(cleanAttachmentLabel ? { attachmentLabel: cleanAttachmentLabel } : {}),
        ...(safeAttachmentUrl ? { attachmentUrl: safeAttachmentUrl } : {}),
        publishedAt,
        active: true,
      };
      db.announcements.unshift(ann);
      db.notifications.unshift({
        id: uniqueId('not'),
        userId: 'all',
        title: cleanTitle,
        message: cleanSummary || cleanContent.slice(0, 240),
        createdAt: formatNow().slice(0, 16),
        readBy: [],
      });
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Membuat Pengumuman',
        `${cleanLetterNo} · ${cleanTitle}`
      );
      await saveDb(db);
      res.status(201).json({ announcement: ann });
    })
  );

  app.put(
    '/api/admin/announcements/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const ann = db.announcements.find((a) => a.id === req.params.id);
      if (!ann) {
        res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
        return;
      }
      const b = (req.body || {}) as Record<string, unknown>;
      let changed = false;
      if (b.title !== undefined) {
        const cleanTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 180) : '';
        if (!cleanTitle) {
          res.status(400).json({ error: 'Judul pengumuman tidak boleh kosong.' });
          return;
        }
        ann.title = cleanTitle;
        changed = true;
      }
      if (b.content !== undefined) {
        const cleanContent = typeof b.content === 'string' ? b.content.trim().slice(0, 4000) : '';
        if (!cleanContent) {
          res.status(400).json({ error: 'Isi pengumuman tidak boleh kosong.' });
          return;
        }
        ann.content = cleanContent;
        changed = true;
      }
      if (b.priority === 'penting' || b.priority === 'reguler') {
        ann.priority = b.priority;
        changed = true;
      }
      if (b.active !== undefined) {
        ann.active = Boolean(b.active);
        changed = true;
      }
      if (b.category !== undefined) {
        const rawCategory = typeof b.category === 'string' ? b.category.trim() : '';
        if (VALID_ANNOUNCEMENT_CATEGORIES.includes(rawCategory as AnnouncementCategory)) {
          ann.category = rawCategory as AnnouncementCategory;
          changed = true;
        }
      }
      if (b.letterNumber !== undefined) {
        ann.letterNumber =
          typeof b.letterNumber === 'string' && b.letterNumber.trim()
            ? b.letterNumber.trim().slice(0, 60)
            : undefined;
        changed = true;
      }
      if (b.targetAudience !== undefined) {
        ann.targetAudience =
          typeof b.targetAudience === 'string' && b.targetAudience.trim()
            ? b.targetAudience.trim().slice(0, 140)
            : undefined;
        changed = true;
      }
      if (b.issuerName !== undefined) {
        ann.issuerName =
          typeof b.issuerName === 'string' && b.issuerName.trim()
            ? b.issuerName.trim().slice(0, 140)
            : undefined;
        changed = true;
      }
      if (b.validUntil !== undefined) {
        const rawValidUntil = typeof b.validUntil === 'string' ? b.validUntil.trim() : '';
        if (rawValidUntil && !/^\d{4}-\d{2}-\d{2}$/.test(rawValidUntil)) {
          res.status(400).json({ error: 'Format tanggal berlaku hingga harus YYYY-MM-DD.' });
          return;
        }
        ann.validUntil = rawValidUntil || undefined;
        changed = true;
      }
      if (b.summary !== undefined) {
        ann.summary =
          typeof b.summary === 'string' && b.summary.trim() ? b.summary.trim().slice(0, 260) : undefined;
        changed = true;
      }
      if (b.attachmentLabel !== undefined) {
        ann.attachmentLabel =
          typeof b.attachmentLabel === 'string' && b.attachmentLabel.trim()
            ? b.attachmentLabel.trim().slice(0, 120)
            : undefined;
        changed = true;
      }
      if (b.attachmentUrl !== undefined) {
        if (typeof b.attachmentUrl === 'string' && b.attachmentUrl.trim()) {
          const safeUrl = sanitizeWebLink(b.attachmentUrl);
          if (!safeUrl) {
            res.status(400).json({ error: 'URL lampiran harus diawali https://, http://, atau /.' });
            return;
          }
          ann.attachmentUrl = safeUrl;
        } else {
          ann.attachmentUrl = undefined;
        }
        changed = true;
      }
      if (b.notifyMembers === true && ann.active) {
        db.notifications.unshift({
          id: uniqueId('not'),
          userId: 'all',
          title: `Pembaruan: ${ann.title}`,
          message: ann.summary || ann.content.slice(0, 240),
          createdAt: formatNow().slice(0, 16),
          readBy: [],
        });
        changed = true;
      }
      if (changed) {
        appendAuditLog(
          db,
          req.authUser!.name,
          req.authUser!.role,
          'Memperbarui Pengumuman',
          `${ann.letterNumber ? ann.letterNumber + ' · ' : ''}${ann.title} (${ann.active ? 'Aktif' : 'Nonaktif'})`
        );
        await saveDb(db);
      }
      res.json({ announcement: ann });
    })
  );

  app.delete(
    '/api/admin/announcements/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.announcements.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
        return;
      }
      const [removed] = db.announcements.splice(idx, 1);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Pengumuman',
        removed.title
      );
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  const VALID_DOCUMENT_CATEGORIES: SpmDatabase['documents'][number]['category'][] = [
    'AD/ART',
    'PKB',
    'Peraturan Perusahaan',
    'Notulen Rapat',
    'Formulir Advokasi',
  ];
  const VALID_DOCUMENT_STATUSES: NonNullable<SpmDatabase['documents'][number]['status']>[] = [
    'Berlaku',
    'Draf',
    'Arsip',
  ];

  app.post(
    '/api/admin/documents',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const b = req.body as Record<string, unknown>;
      const cleanTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : '';
      const cleanSummary = typeof b.summary === 'string' ? b.summary.trim().slice(0, 2000) : '';
      if (!cleanTitle || !cleanSummary) {
        res.status(400).json({ error: 'Judul dan ringkasan dokumen wajib diisi.' });
        return;
      }

      const cleanCategory =
        typeof b.category === 'string' && b.category.trim() ? b.category.trim() : 'Notulen Rapat';
      if (
        !VALID_DOCUMENT_CATEGORIES.includes(
          cleanCategory as SpmDatabase['documents'][number]['category']
        )
      ) {
        res.status(400).json({ error: 'Kategori dokumen tidak valid.' });
        return;
      }

      const cleanStatus =
        typeof b.status === 'string' && b.status.trim() ? b.status.trim() : 'Berlaku';
      if (
        !VALID_DOCUMENT_STATUSES.includes(
          cleanStatus as NonNullable<SpmDatabase['documents'][number]['status']>
        )
      ) {
        res.status(400).json({ error: 'Status dokumen tidak valid.' });
        return;
      }

      const cleanAttachmentUrl =
        typeof b.attachmentUrl === 'string' && b.attachmentUrl.trim()
          ? b.attachmentUrl.trim()
          : undefined;
      if (cleanAttachmentUrl && !isSafeNewsAssetUrl(cleanAttachmentUrl)) {
        res.status(400).json({ error: 'Tautan atau berkas lampiran dokumen tidak valid atau tidak aman.' });
        return;
      }

      const cleanEffectiveDate =
        typeof b.effectiveDate === 'string' && b.effectiveDate.trim()
          ? b.effectiveDate.trim()
          : undefined;
      if (cleanEffectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanEffectiveDate)) {
        res.status(400).json({ error: 'Format tanggal berlaku dokumen harus YYYY-MM-DD.' });
        return;
      }

      const cleanTags = Array.isArray(b.tags)
        ? b.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().slice(0, 50))
            .filter(Boolean)
            .slice(0, 10)
        : undefined;

      const cleanDocumentNumber =
        typeof b.documentNumber === 'string' && b.documentNumber.trim()
          ? b.documentNumber.trim().slice(0, 120)
          : undefined;
      const cleanIssuer =
        typeof b.issuer === 'string' && b.issuer.trim() ? b.issuer.trim().slice(0, 200) : undefined;
      const cleanAttachmentName =
        typeof b.attachmentName === 'string' && b.attachmentName.trim()
          ? b.attachmentName.trim().slice(0, 180)
          : undefined;

      const doc: SpmDatabase['documents'][number] = {
        id: uniqueId('doc'),
        title: cleanTitle,
        category: cleanCategory as SpmDatabase['documents'][number]['category'],
        version: (typeof b.version === 'string' && b.version.trim().slice(0, 60)) || 'v1.0',
        ...(cleanDocumentNumber ? { documentNumber: cleanDocumentNumber } : {}),
        ...(cleanEffectiveDate ? { effectiveDate: cleanEffectiveDate } : {}),
        ...(cleanIssuer ? { issuer: cleanIssuer } : {}),
        status: cleanStatus as NonNullable<SpmDatabase['documents'][number]['status']>,
        ...(cleanTags && cleanTags.length > 0 ? { tags: cleanTags } : {}),
        ...(cleanAttachmentUrl ? { attachmentUrl: cleanAttachmentUrl } : {}),
        ...(cleanAttachmentName ? { attachmentName: cleanAttachmentName } : {}),
        updatedAt: todayIso(),
        fileSize: (typeof b.fileSize === 'string' && b.fileSize.trim().slice(0, 40)) || '540 KB',
        summary: cleanSummary,
        contentPreview:
          (typeof b.contentPreview === 'string' && b.contentPreview.trim().slice(0, 5000)) ||
          cleanSummary,
        memberOnly: typeof b.memberOnly === 'boolean' ? b.memberOnly : true,
      };
      db.documents.unshift(doc);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menambahkan Dokumen',
        `${doc.title} (${doc.category} · ${doc.version})`
      );
      await saveDb(db);
      res.status(201).json({ document: doc });
    })
  );

  app.put(
    '/api/admin/documents/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const target = db.documents.find((d) => d.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }

      const b = req.body as Record<string, unknown>;
      const cleanTitle = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : target.title;
      const cleanSummary =
        typeof b.summary === 'string' ? b.summary.trim().slice(0, 2000) : target.summary;
      if (!cleanTitle || !cleanSummary) {
        res.status(400).json({ error: 'Judul dan ringkasan dokumen wajib diisi.' });
        return;
      }

      const cleanCategory =
        typeof b.category === 'string' && b.category.trim() ? b.category.trim() : target.category;
      if (
        !VALID_DOCUMENT_CATEGORIES.includes(
          cleanCategory as SpmDatabase['documents'][number]['category']
        )
      ) {
        res.status(400).json({ error: 'Kategori dokumen tidak valid.' });
        return;
      }

      if (b.status !== undefined) {
        const cleanStatus = typeof b.status === 'string' ? b.status.trim() : '';
        if (
          !VALID_DOCUMENT_STATUSES.includes(
            cleanStatus as NonNullable<SpmDatabase['documents'][number]['status']>
          )
        ) {
          res.status(400).json({ error: 'Status dokumen tidak valid.' });
          return;
        }
        target.status = cleanStatus as NonNullable<SpmDatabase['documents'][number]['status']>;
      }

      if (b.attachmentUrl !== undefined) {
        const cleanAttachmentUrl = typeof b.attachmentUrl === 'string' ? b.attachmentUrl.trim() : '';
        if (cleanAttachmentUrl && !isSafeNewsAssetUrl(cleanAttachmentUrl)) {
          res.status(400).json({
            error: 'Tautan atau berkas lampiran dokumen tidak valid atau tidak aman.',
          });
          return;
        }
        target.attachmentUrl = cleanAttachmentUrl || undefined;
      }

      if (b.effectiveDate !== undefined) {
        const cleanEffectiveDate =
          typeof b.effectiveDate === 'string' ? b.effectiveDate.trim() : '';
        if (cleanEffectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanEffectiveDate)) {
          res.status(400).json({ error: 'Format tanggal berlaku dokumen harus YYYY-MM-DD.' });
          return;
        }
        target.effectiveDate = cleanEffectiveDate || undefined;
      }

      target.title = cleanTitle;
      target.category = cleanCategory as SpmDatabase['documents'][number]['category'];
      target.summary = cleanSummary;
      target.updatedAt = todayIso();

      if (b.version !== undefined && typeof b.version === 'string' && b.version.trim()) {
        target.version = b.version.trim().slice(0, 60);
      }
      if (b.documentNumber !== undefined) {
        target.documentNumber =
          typeof b.documentNumber === 'string' && b.documentNumber.trim()
            ? b.documentNumber.trim().slice(0, 120)
            : undefined;
      }
      if (b.issuer !== undefined) {
        target.issuer =
          typeof b.issuer === 'string' && b.issuer.trim() ? b.issuer.trim().slice(0, 200) : undefined;
      }
      if (b.attachmentName !== undefined) {
        target.attachmentName =
          typeof b.attachmentName === 'string' && b.attachmentName.trim()
            ? b.attachmentName.trim().slice(0, 180)
            : undefined;
      }
      if (b.fileSize !== undefined && typeof b.fileSize === 'string' && b.fileSize.trim()) {
        target.fileSize = b.fileSize.trim().slice(0, 40);
      }
      if (b.contentPreview !== undefined) {
        target.contentPreview =
          typeof b.contentPreview === 'string' && b.contentPreview.trim()
            ? b.contentPreview.trim().slice(0, 5000)
            : cleanSummary;
      }
      if (b.tags !== undefined) {
        const cleanTags = Array.isArray(b.tags)
          ? b.tags
              .filter((t): t is string => typeof t === 'string')
              .map((t) => t.trim().slice(0, 50))
              .filter(Boolean)
              .slice(0, 10)
          : [];
        target.tags = cleanTags.length > 0 ? cleanTags : undefined;
      }
      if (typeof b.memberOnly === 'boolean') {
        target.memberOnly = b.memberOnly;
      }

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Dokumen',
        `${target.title} (${target.category} · ${target.version})`
      );
      await saveDb(db);
      res.json({ document: target });
    })
  );

  app.delete(
    '/api/admin/documents/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.documents.findIndex((d) => d.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      const [rem] = db.documents.splice(idx, 1);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menghapus Dokumen', rem.title);
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  // 5a-bis. Periode PKB & Informasi Ketenagakerjaan (2024-2026, 2026-2028, dan seterusnya)
  const VALID_PKB_STATUSES: PkbPeriodStatus[] = ['Berlaku', 'Draf Perundingan', 'Arsip'];
  const VALID_PKB_TOPICS: PkbClauseTopic[] = [
    'Upah & Lembur',
    'K3 & CPOB',
    'Cuti & Hak Normatif',
    'Bipartit & Advokasi',
    'Kesejahteraan & Shift',
  ];
  const VALID_PKB_CHANGE_TYPES: PkbClauseChangeType[] = ['Tetap', 'Diperbarui', 'Baru'];

  function normalizePkbClausesInput(rawClauses: unknown): PkbClause[] | { error: string } {
    if (!Array.isArray(rawClauses)) {
      return { error: 'Daftar pasal/panduan ketenagakerjaan wajib berupa array.' };
    }
    const normalized: PkbClause[] = [];
    for (let i = 0; i < rawClauses.length && normalized.length < 40; i++) {
      const item = rawClauses[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const code = typeof obj.code === 'string' ? obj.code.trim().slice(0, 100) : '';
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 200) : '';
      const summary = typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 2000) : '';
      if (!code || !title || !summary) {
        return { error: `Pasal ke-${i + 1}: kode pasal, judul, dan ringkasan wajib diisi.` };
      }
      const topicRaw = typeof obj.topic === 'string' ? obj.topic.trim() : 'Upah & Lembur';
      const topic = VALID_PKB_TOPICS.includes(topicRaw as PkbClauseTopic)
        ? (topicRaw as PkbClauseTopic)
        : 'Upah & Lembur';
      const changeRaw = typeof obj.changeType === 'string' ? obj.changeType.trim() : 'Tetap';
      const changeType = VALID_PKB_CHANGE_TYPES.includes(changeRaw as PkbClauseChangeType)
        ? (changeRaw as PkbClauseChangeType)
        : 'Tetap';
      const points = Array.isArray(obj.points)
        ? obj.points
            .filter((p): p is string => typeof p === 'string')
            .map((p) => p.trim().slice(0, 500))
            .filter(Boolean)
            .slice(0, 12)
        : [];
      const changeNote =
        typeof obj.changeNote === 'string' && obj.changeNote.trim()
          ? obj.changeNote.trim().slice(0, 500)
          : undefined;
      normalized.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 80)
            : uniqueId('cl'),
        code,
        topic,
        title,
        summary,
        points,
        changeType,
        ...(changeNote ? { changeNote } : {}),
      });
    }
    return normalized;
  }

  app.post(
    '/api/admin/pkb-periods',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!Array.isArray(db.pkbPeriods)) db.pkbPeriods = [];

      const b = req.body as Record<string, unknown>;
      const periodLabel = typeof b.periodLabel === 'string' ? b.periodLabel.trim().slice(0, 60) : '';
      const title = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : '';
      const summary = typeof b.summary === 'string' ? b.summary.trim().slice(0, 2000) : '';
      if (!periodLabel || !title || !summary) {
        res.status(400).json({ error: 'Label periode, judul PKB, dan ringkasan wajib diisi.' });
        return;
      }

      const startYear = Number(b.startYear);
      const endYear = Number(b.endYear);
      if (
        !Number.isInteger(startYear) ||
        !Number.isInteger(endYear) ||
        startYear < 2000 ||
        startYear > 2100 ||
        endYear < startYear ||
        endYear > 2110
      ) {
        res.status(400).json({ error: 'Tahun mulai dan tahun berakhir periode PKB tidak valid.' });
        return;
      }

      const statusRaw = typeof b.status === 'string' && b.status.trim() ? b.status.trim() : 'Draf Perundingan';
      if (!VALID_PKB_STATUSES.includes(statusRaw as PkbPeriodStatus)) {
        res.status(400).json({ error: 'Status periode PKB tidak valid.' });
        return;
      }

      const cleanEffectiveDate =
        typeof b.effectiveDate === 'string' && b.effectiveDate.trim()
          ? b.effectiveDate.trim()
          : undefined;
      if (cleanEffectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanEffectiveDate)) {
        res.status(400).json({ error: 'Format tanggal berlaku PKB harus YYYY-MM-DD.' });
        return;
      }

      const cleanAttachmentUrl =
        typeof b.attachmentUrl === 'string' && b.attachmentUrl.trim()
          ? b.attachmentUrl.trim()
          : undefined;
      if (cleanAttachmentUrl && !isSafeNewsAssetUrl(cleanAttachmentUrl)) {
        res.status(400).json({ error: 'Tautan atau berkas lampiran PKB tidak valid atau tidak aman.' });
        return;
      }

      let clauses: PkbClause[] = [];
      if (Array.isArray(b.clauses)) {
        const parsedClauses = normalizePkbClausesInput(b.clauses);
        if (!Array.isArray(parsedClauses)) {
          res.status(400).json({ error: parsedClauses.error });
          return;
        }
        clauses = parsedClauses;
      } else if (typeof b.copyFromPeriodId === 'string' && b.copyFromPeriodId.trim()) {
        const source = db.pkbPeriods.find((p) => p.id === b.copyFromPeriodId);
        if (source) {
          clauses = source.clauses.map((c) => ({
            ...c,
            id: uniqueId('cl'),
            changeType: 'Tetap',
            changeNote: undefined,
          }));
        }
      }

      const highlightChanges = Array.isArray(b.highlightChanges)
        ? b.highlightChanges
            .filter((h): h is string => typeof h === 'string')
            .map((h) => h.trim().slice(0, 300))
            .filter(Boolean)
            .slice(0, 12)
        : [];

      const cleanLinkedDocId =
        typeof b.linkedDocumentId === 'string' &&
        b.linkedDocumentId.trim() &&
        db.documents.some((d) => d.id === b.linkedDocumentId)
          ? b.linkedDocumentId.trim()
          : undefined;

      const cleanRegNo =
        typeof b.registrationNumber === 'string' && b.registrationNumber.trim()
          ? b.registrationNumber.trim().slice(0, 140)
          : undefined;
      const cleanAttachmentName =
        typeof b.attachmentName === 'string' && b.attachmentName.trim()
          ? b.attachmentName.trim().slice(0, 180)
          : undefined;

      const newPeriod: PkbPeriod = {
        id: uniqueId('pkb'),
        periodLabel,
        title,
        startYear,
        endYear,
        status: statusRaw as PkbPeriodStatus,
        ...(cleanRegNo ? { registrationNumber: cleanRegNo } : {}),
        ...(cleanEffectiveDate ? { effectiveDate: cleanEffectiveDate } : {}),
        summary,
        highlightChanges,
        ...(cleanLinkedDocId ? { linkedDocumentId: cleanLinkedDocId } : {}),
        ...(cleanAttachmentUrl ? { attachmentUrl: cleanAttachmentUrl } : {}),
        ...(cleanAttachmentName ? { attachmentName: cleanAttachmentName } : {}),
        memberOnlyDocument: typeof b.memberOnlyDocument === 'boolean' ? b.memberOnlyDocument : false,
        clauses,
        orderIndex:
          typeof b.orderIndex === 'number' && Number.isFinite(b.orderIndex)
            ? Math.round(b.orderIndex)
            : 1,
        updatedAt: todayIso(),
      };

      db.pkbPeriods.unshift(newPeriod);
      db.pkbPeriods.sort((a, bItem) => bItem.startYear - a.startYear || a.orderIndex - bItem.orderIndex);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menambahkan Periode PKB',
        `${newPeriod.periodLabel} (${newPeriod.status})`
      );
      await saveDb(db);
      res.status(201).json({ pkbPeriod: newPeriod });
    })
  );

  app.put(
    '/api/admin/pkb-periods/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!Array.isArray(db.pkbPeriods)) db.pkbPeriods = [];
      const target = db.pkbPeriods.find((p) => p.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Periode PKB tidak ditemukan.' });
        return;
      }

      const b = req.body as Record<string, unknown>;
      const periodLabel =
        typeof b.periodLabel === 'string' ? b.periodLabel.trim().slice(0, 60) : target.periodLabel;
      const title = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : target.title;
      const summary =
        typeof b.summary === 'string' ? b.summary.trim().slice(0, 2000) : target.summary;
      if (!periodLabel || !title || !summary) {
        res.status(400).json({ error: 'Label periode, judul PKB, dan ringkasan wajib diisi.' });
        return;
      }

      if (b.startYear !== undefined || b.endYear !== undefined) {
        const startYear = b.startYear !== undefined ? Number(b.startYear) : target.startYear;
        const endYear = b.endYear !== undefined ? Number(b.endYear) : target.endYear;
        if (
          !Number.isInteger(startYear) ||
          !Number.isInteger(endYear) ||
          startYear < 2000 ||
          startYear > 2100 ||
          endYear < startYear ||
          endYear > 2110
        ) {
          res.status(400).json({ error: 'Tahun mulai dan tahun berakhir periode PKB tidak valid.' });
          return;
        }
        target.startYear = startYear;
        target.endYear = endYear;
      }

      if (b.status !== undefined) {
        const statusRaw = typeof b.status === 'string' ? b.status.trim() : '';
        if (!VALID_PKB_STATUSES.includes(statusRaw as PkbPeriodStatus)) {
          res.status(400).json({ error: 'Status periode PKB tidak valid.' });
          return;
        }
        target.status = statusRaw as PkbPeriodStatus;
      }

      if (b.effectiveDate !== undefined) {
        const cleanEffectiveDate =
          typeof b.effectiveDate === 'string' ? b.effectiveDate.trim() : '';
        if (cleanEffectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanEffectiveDate)) {
          res.status(400).json({ error: 'Format tanggal berlaku PKB harus YYYY-MM-DD.' });
          return;
        }
        target.effectiveDate = cleanEffectiveDate || undefined;
      }

      if (b.attachmentUrl !== undefined) {
        const cleanAttachmentUrl =
          typeof b.attachmentUrl === 'string' ? b.attachmentUrl.trim() : '';
        if (cleanAttachmentUrl && !isSafeNewsAssetUrl(cleanAttachmentUrl)) {
          res.status(400).json({ error: 'Tautan atau berkas lampiran PKB tidak valid atau tidak aman.' });
          return;
        }
        target.attachmentUrl = cleanAttachmentUrl || undefined;
      }

      if (b.clauses !== undefined) {
        const parsedClauses = normalizePkbClausesInput(b.clauses);
        if (!Array.isArray(parsedClauses)) {
          res.status(400).json({ error: parsedClauses.error });
          return;
        }
        target.clauses = parsedClauses;
      }

      if (b.highlightChanges !== undefined) {
        target.highlightChanges = Array.isArray(b.highlightChanges)
          ? b.highlightChanges
              .filter((h): h is string => typeof h === 'string')
              .map((h) => h.trim().slice(0, 300))
              .filter(Boolean)
              .slice(0, 12)
          : [];
      }

      if (b.linkedDocumentId !== undefined) {
        const cleanLinkedDocId =
          typeof b.linkedDocumentId === 'string' ? b.linkedDocumentId.trim() : '';
        target.linkedDocumentId =
          cleanLinkedDocId && db.documents.some((d) => d.id === cleanLinkedDocId)
            ? cleanLinkedDocId
            : undefined;
      }

      if (b.registrationNumber !== undefined) {
        target.registrationNumber =
          typeof b.registrationNumber === 'string' && b.registrationNumber.trim()
            ? b.registrationNumber.trim().slice(0, 140)
            : undefined;
      }

      if (b.attachmentName !== undefined) {
        target.attachmentName =
          typeof b.attachmentName === 'string' && b.attachmentName.trim()
            ? b.attachmentName.trim().slice(0, 180)
            : undefined;
      }

      if (typeof b.memberOnlyDocument === 'boolean') {
        target.memberOnlyDocument = b.memberOnlyDocument;
      }

      if (typeof b.orderIndex === 'number' && Number.isFinite(b.orderIndex)) {
        target.orderIndex = Math.round(b.orderIndex);
      }

      target.periodLabel = periodLabel;
      target.title = title;
      target.summary = summary;
      target.updatedAt = todayIso();

      db.pkbPeriods.sort((a, bItem) => bItem.startYear - a.startYear || a.orderIndex - bItem.orderIndex);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Periode PKB',
        `${target.periodLabel} (${target.status})`
      );
      await saveDb(db);
      res.json({ pkbPeriod: target });
    })
  );

  app.delete(
    '/api/admin/pkb-periods/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!Array.isArray(db.pkbPeriods)) db.pkbPeriods = [];
      if (db.pkbPeriods.length <= 1) {
        res.status(400).json({ error: 'Minimal 1 periode PKB harus tetap tersedia sebagai rujukan utama.' });
        return;
      }
      const idx = db.pkbPeriods.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Periode PKB tidak ditemukan.' });
        return;
      }
      const [removed] = db.pkbPeriods.splice(idx, 1);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Periode PKB',
        removed.periodLabel
      );
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  // 5b. Galeri Media & Aset Dokumen
  app.post(
    '/api/admin/media',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!Array.isArray(db.mediaAssets)) {
        db.mediaAssets = [];
      }
      const rawItems = Array.isArray((req.body as { items?: unknown }).items)
        ? (req.body as { items: unknown[] }).items
        : [];

      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Minimal satu berkas foto atau dokumen wajib dikirim.' });
        return;
      }

      const added: MediaAsset[] = [];
      const existingUrls = new Set(db.mediaAssets.map((m) => m.url));

      for (const raw of rawItems.slice(0, 20)) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Partial<MediaAsset>;
        if (!item.name || !isSafeNewsAssetUrl(item.url)) continue;
        const cleanUrl = item.url.trim();
        if (existingUrls.has(cleanUrl)) continue;

        const kind: 'photo' | 'document' =
          item.kind === 'photo' || item.kind === 'document'
            ? item.kind
            : cleanUrl.startsWith('data:image/') ||
                /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(cleanUrl)
              ? 'photo'
              : 'document';
        const est = estimateAssetSize(cleanUrl);
        const asset: MediaAsset = {
          id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: String(item.name).trim().slice(0, 140),
          kind,
          fileType:
            typeof item.fileType === 'string' && item.fileType.trim()
              ? item.fileType.trim().slice(0, 60)
              : kind === 'photo'
                ? 'Foto'
                : 'Dokumen',
          fileSize:
            typeof item.fileSize === 'string' && item.fileSize.trim()
              ? item.fileSize.trim().slice(0, 30)
              : est.fileSize,
          sizeBytes:
            typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes)
              ? item.sizeBytes
              : est.sizeBytes,
          url: cleanUrl,
          caption:
            typeof item.caption === 'string' && item.caption.trim()
              ? item.caption.trim().slice(0, 200)
              : undefined,
          uploadedAt: todayIso(),
          uploadedBy: req.authUser!.name,
        };
        db.mediaAssets.unshift(asset);
        added.push(asset);
        existingUrls.add(cleanUrl);
      }

      if (added.length === 0) {
        res.status(400).json({
          error:
            'Tidak ada aset valid baru yang ditambahkan (pastikan format aman dan bukan duplikat).',
        });
        return;
      }

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mengunggah Aset ke Galeri Media',
        `${added.length} berkas (${added
          .map((a) => a.name)
          .slice(0, 2)
          .join(', ')})`
      );
      await saveDb(db);
      res.status(201).json({ added, mediaAssets: db.mediaAssets });
    })
  );

  app.delete(
    '/api/admin/media/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!Array.isArray(db.mediaAssets)) {
        db.mediaAssets = [];
      }
      const idx = db.mediaAssets.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Aset media tidak ditemukan.' });
        return;
      }
      const target = db.mediaAssets[idx];
      const usages = findMediaAssetUsages(db, target.url);
      if (usages.length > 0) {
        res.status(409).json({
          error: `Aset "${target.name}" masih digunakan pada ${usages.length} konten (${usages[0]}). Lepaskan referensi terlebih dahulu sebelum menghapus.`,
        });
        return;
      }

      db.mediaAssets.splice(idx, 1);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menghapus Aset Media', target.name);
      await saveDb(db);
      res.json({ ok: true, mediaAssets: db.mediaAssets });
    })
  );

  app.post(
    '/api/admin/media/bulk-delete',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!Array.isArray(db.mediaAssets)) {
        db.mediaAssets = [];
      }
      const body = (req.body || {}) as { ids?: unknown; unusedOnly?: unknown };
      const idSet = Array.isArray(body.ids)
        ? new Set(body.ids.filter((id): id is string => typeof id === 'string'))
        : null;
      const unusedOnly = Boolean(body.unusedOnly);

      const deletedIds: string[] = [];
      let skippedUsedCount = 0;
      const remaining: MediaAsset[] = [];

      for (const asset of db.mediaAssets) {
        const targeted = unusedOnly ? true : idSet ? idSet.has(asset.id) : false;
        if (!targeted) {
          remaining.push(asset);
          continue;
        }
        const usages = findMediaAssetUsages(db, asset.url);
        if (usages.length > 0) {
          skippedUsedCount += 1;
          remaining.push(asset);
        } else {
          deletedIds.push(asset.id);
        }
      }

      db.mediaAssets = remaining;
      if (deletedIds.length > 0) {
        appendAuditLog(
          db,
          req.authUser!.name,
          req.authUser!.role,
          'Menghapus Massal Aset Tidak Terpakai',
          `${deletedIds.length} berkas dihapus`
        );
        await saveDb(db);
      }

      res.json({
        deletedIds,
        deletedCount: deletedIds.length,
        skippedUsedCount,
        mediaAssets: db.mediaAssets,
      });
    })
  );

  const VALID_FINANCE_PAYMENT_METHODS: NonNullable<
    SpmDatabase['financeEntries'][number]['paymentMethod']
  >[] = [
    'Transfer Bank',
    'Tunai / Kas Kecil',
    'Potong Gaji (Payroll)',
    'QRIS / Virtual Account',
    'Lainnya',
  ];

  function buildFinanceRefNo(db: SpmDatabase, type: 'pemasukan' | 'pengeluaran', date: string): string {
    const prefix = type === 'pemasukan' ? 'BKM' : 'BKK';
    const ym = (date || todayIso()).slice(0, 7).replace('-', '');
    let seq = 1;
    const existingRefs = new Set(
      db.financeEntries.map((f) => (f.referenceNo || '').toUpperCase()).filter(Boolean)
    );
    let candidate = `${prefix}-${ym}-${String(seq).padStart(3, '0')}`;
    while (existingRefs.has(candidate)) {
      seq += 1;
      candidate = `${prefix}-${ym}-${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  }

  // 6. Manajemen Keuangan
  app.post(
    '/api/admin/finance',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const {
        date,
        type,
        category,
        description,
        amount,
        paymentMethod,
        referenceNo,
        counterparty,
        departmentId,
        notes,
      } = req.body as {
        date?: string;
        type?: string;
        category?: string;
        description?: string;
        amount?: unknown;
        paymentMethod?: string;
        referenceNo?: string;
        counterparty?: string;
        departmentId?: string;
        notes?: string;
      };
      const cleanDesc = typeof description === 'string' ? description.trim().slice(0, 400) : '';
      const numAmount = Number(amount);
      if (!cleanDesc || !Number.isFinite(numAmount) || numAmount <= 0 || numAmount > 1_000_000_000) {
        res
          .status(400)
          .json({ error: 'Uraian transaksi dan nominal valid lebih dari 0 wajib diisi.' });
        return;
      }
      const safeDate =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayIso();
      const safeType = type === 'pemasukan' ? ('pemasukan' as const) : ('pengeluaran' as const);
      const safeMethod =
        typeof paymentMethod === 'string' &&
        VALID_FINANCE_PAYMENT_METHODS.includes(
          paymentMethod.trim() as (typeof VALID_FINANCE_PAYMENT_METHODS)[number]
        )
          ? (paymentMethod.trim() as (typeof VALID_FINANCE_PAYMENT_METHODS)[number])
          : 'Transfer Bank';
      const cleanRef =
        typeof referenceNo === 'string' && referenceNo.trim()
          ? referenceNo.trim().slice(0, 50)
          : buildFinanceRefNo(db, safeType, safeDate);
      const cleanCounterparty =
        typeof counterparty === 'string' && counterparty.trim()
          ? counterparty.trim().slice(0, 120)
          : undefined;
      const cleanDeptId =
        typeof departmentId === 'string' &&
        departmentId.trim() &&
        departmentId.trim() !== 'umum' &&
        db.departments.some((d) => d.id === departmentId.trim())
          ? departmentId.trim()
          : undefined;
      const cleanNotes =
        typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 300) : undefined;

      const entry: SpmDatabase['financeEntries'][number] = {
        id: uniqueId('fin'),
        date: safeDate,
        type: safeType,
        category:
          (typeof category === 'string' && category.trim().slice(0, 80)) ||
          'Operasional Sekretariat',
        description: cleanDesc,
        amount: Math.round(numAmount),
        recordedBy: req.authUser!.name,
        paymentMethod: safeMethod,
        referenceNo: cleanRef,
        ...(cleanCounterparty ? { counterparty: cleanCounterparty } : {}),
        ...(cleanDeptId ? { departmentId: cleanDeptId } : {}),
        ...(cleanNotes ? { notes: cleanNotes } : {}),
      };
      db.financeEntries.unshift(entry);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mencatat Transaksi Keuangan',
        `${entry.referenceNo || ''} ${entry.type.toUpperCase()} Rp ${entry.amount.toLocaleString('id-ID')}`.trim()
      );
      await saveDb(db);
      res.status(201).json({ entry });
    })
  );

  app.put(
    '/api/admin/finance/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const entry = db.financeEntries.find((f) => f.id === req.params.id);
      if (!entry) {
        res.status(404).json({ error: 'Entri transaksi kas tidak ditemukan.' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())) {
        entry.date = body.date.trim();
      }
      if (body.type === 'pemasukan' || body.type === 'pengeluaran') {
        entry.type = body.type;
      }
      if (typeof body.category === 'string' && body.category.trim()) {
        entry.category = body.category.trim().slice(0, 80);
      }
      if (typeof body.description === 'string') {
        const cleanDesc = body.description.trim().slice(0, 400);
        if (!cleanDesc) {
          res.status(400).json({ error: 'Uraian transaksi wajib diisi.' });
          return;
        }
        entry.description = cleanDesc;
      }
      if (body.amount !== undefined) {
        const num = Number(body.amount);
        if (!Number.isFinite(num) || num <= 0 || num > 1_000_000_000) {
          res.status(400).json({ error: 'Nominal transaksi harus lebih dari 0.' });
          return;
        }
        entry.amount = Math.round(num);
      }
      if (
        typeof body.paymentMethod === 'string' &&
        VALID_FINANCE_PAYMENT_METHODS.includes(
          body.paymentMethod.trim() as (typeof VALID_FINANCE_PAYMENT_METHODS)[number]
        )
      ) {
        entry.paymentMethod =
          body.paymentMethod.trim() as (typeof VALID_FINANCE_PAYMENT_METHODS)[number];
      }
      if (body.referenceNo !== undefined) {
        entry.referenceNo =
          typeof body.referenceNo === 'string' && body.referenceNo.trim()
            ? body.referenceNo.trim().slice(0, 50)
            : undefined;
      }
      if (body.counterparty !== undefined) {
        entry.counterparty =
          typeof body.counterparty === 'string' && body.counterparty.trim()
            ? body.counterparty.trim().slice(0, 120)
            : undefined;
      }
      if (body.departmentId !== undefined) {
        const rawDept = typeof body.departmentId === 'string' ? body.departmentId.trim() : '';
        entry.departmentId =
          rawDept && rawDept !== 'umum' && db.departments.some((d) => d.id === rawDept)
            ? rawDept
            : undefined;
      }
      if (body.notes !== undefined) {
        entry.notes =
          typeof body.notes === 'string' && body.notes.trim()
            ? body.notes.trim().slice(0, 300)
            : undefined;
      }

      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Transaksi Keuangan',
        `${entry.referenceNo || entry.id} · ${entry.category} Rp ${entry.amount.toLocaleString('id-ID')}`
      );
      await saveDb(db);
      res.json({ entry });
    })
  );

  app.delete(
    '/api/admin/finance/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.financeEntries.findIndex((f) => f.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Entri transaksi kas tidak ditemukan.' });
        return;
      }
      const [removed] = db.financeEntries.splice(idx, 1);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Transaksi Keuangan',
        `${removed.category} Rp ${removed.amount.toLocaleString('id-ID')}`
      );
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  const VALID_DUES_METHODS: SpmDatabase['dues'][number]['method'][] = [
    'Potong Gaji (Payroll)',
    'Transfer Rekening SPM',
  ];
  const VALID_DUES_STATUSES: SpmDatabase['dues'][number]['status'][] = [
    'Lunas',
    'Menunggu Verifikasi',
    'Tertunggak',
  ];

  app.post(
    '/api/admin/dues',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const body = (req.body || {}) as Record<string, unknown>;
      const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
      const period = typeof body.period === 'string' ? body.period.trim().slice(0, 60) : '';
      const amount = Number(body.amount);
      if (!userId || !period || !Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) {
        res.status(400).json({ error: 'Anggota, periode iuran, dan nominal valid wajib diisi.' });
        return;
      }
      const member = db.users.find((u) => u.id === userId);
      if (!member || isHiddenSuperAdmin(member)) {
        res.status(404).json({ error: 'Akun anggota tidak ditemukan.' });
        return;
      }
      if (
        db.dues.some(
          (d) => d.userId === member.id && d.period.toLowerCase() === period.toLowerCase()
        )
      ) {
        res.status(409).json({
          error: `Catatan iuran untuk ${member.name} periode "${period}" sudah ada.`,
        });
        return;
      }
      const rawMethod = typeof body.method === 'string' ? body.method.trim() : '';
      const safeMethod = VALID_DUES_METHODS.includes(
        rawMethod as SpmDatabase['dues'][number]['method']
      )
        ? (rawMethod as SpmDatabase['dues'][number]['method'])
        : 'Potong Gaji (Payroll)';
      const rawStatus = typeof body.status === 'string' ? body.status.trim() : '';
      const safeStatus = VALID_DUES_STATUSES.includes(
        rawStatus as SpmDatabase['dues'][number]['status']
      )
        ? (rawStatus as SpmDatabase['dues'][number]['status'])
        : 'Lunas';
      const paidAt =
        safeStatus === 'Lunas'
          ? typeof body.paidAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.paidAt.trim())
            ? body.paidAt.trim()
            : todayIso()
          : undefined;

      const record: SpmDatabase['dues'][number] = {
        id: uniqueId('dues'),
        userId: member.id,
        memberName: member.name,
        period,
        amount: Math.round(amount),
        method: safeMethod,
        status: safeStatus,
        paidAt,
      };
      db.dues.unshift(record);
      syncDuesRecordWithFinance(db, record, req.authUser!.name);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mencatat Iuran Anggota',
        `${member.name} (${period}) · ${safeStatus}`
      );
      await saveDb(db);
      res.status(201).json({ dues: record });
    })
  );

  app.put(
    '/api/admin/dues/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const record = db.dues.find((d) => d.id === req.params.id);
      if (!record) {
        res.status(404).json({ error: 'Catatan iuran tidak ditemukan.' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      if (body.status !== undefined) {
        const cleanStatus = typeof body.status === 'string' ? body.status.trim() : '';
        if (
          !VALID_DUES_STATUSES.includes(cleanStatus as SpmDatabase['dues'][number]['status'])
        ) {
          res.status(400).json({ error: 'Status iuran tidak valid.' });
          return;
        }
        record.status = cleanStatus as SpmDatabase['dues'][number]['status'];
        if (record.status === 'Lunas' && !record.paidAt) {
          record.paidAt = todayIso();
        } else if (record.status === 'Tertunggak') {
          record.paidAt = undefined;
        }
      }
      if (body.method !== undefined) {
        const cleanMethod = typeof body.method === 'string' ? body.method.trim() : '';
        if (
          !VALID_DUES_METHODS.includes(cleanMethod as SpmDatabase['dues'][number]['method'])
        ) {
          res.status(400).json({ error: 'Metode pembayaran iuran tidak valid.' });
          return;
        }
        record.method = cleanMethod as SpmDatabase['dues'][number]['method'];
      }
      if (body.amount !== undefined) {
        const num = Number(body.amount);
        if (!Number.isFinite(num) || num <= 0 || num > 100_000_000) {
          res.status(400).json({ error: 'Nominal iuran harus lebih dari 0.' });
          return;
        }
        record.amount = Math.round(num);
      }
      if (body.paidAt !== undefined) {
        record.paidAt =
          typeof body.paidAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.paidAt.trim())
            ? body.paidAt.trim()
            : record.paidAt;
      }
      syncDuesRecordWithFinance(db, record, req.authUser!.name);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Status Iuran',
        `${record.memberName} (${record.period}) → ${record.status}`
      );
      await saveDb(db);
      res.json({ dues: record });
    })
  );

  app.delete(
    '/api/admin/dues/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.dues.findIndex((d) => d.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Catatan iuran tidak ditemukan.' });
        return;
      }
      const [removed] = db.dues.splice(idx, 1);
      const linkedFinIdx = db.financeEntries.findIndex((f) => f.id === `fin-dues-${removed.id}`);
      if (linkedFinIdx !== -1) {
        db.financeEntries.splice(linkedFinIdx, 1);
      }
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Catatan Iuran',
        `${removed.memberName} (${removed.period})`
      );
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  app.put(
    '/api/admin/contact-messages/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const msg = db.contactMessages.find((m) => m.id === req.params.id);
      if (!msg) {
        res.status(404).json({ error: 'Pesan kontak tidak ditemukan.' });
        return;
      }
      const { status } = (req.body || {}) as { status?: unknown };
      if (status !== 'Belum Dibaca' && status !== 'Ditindaklanjuti') {
        res.status(400).json({ error: 'Status pesan kontak tidak valid.' });
        return;
      }
      msg.status = status;
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Pesan Kontak',
        `${msg.subject} → ${msg.status}`
      );
      await saveDb(db);
      res.json({ message: msg });
    })
  );

  app.delete(
    '/api/admin/contact-messages/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const idx = db.contactMessages.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pesan kontak tidak ditemukan.' });
        return;
      }
      const [removed] = db.contactMessages.splice(idx, 1);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menghapus Pesan Kontak',
        removed.subject
      );
      await saveDb(db);
      res.json({ ok: true });
    })
  );

  // 7. Pengaturan Sistem (Admin)
  app.put(
    '/api/admin/settings',
    requireAdmin,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!resolveFreshAuthUser(req, res, db, 'admin')) return;
      const body = (req.body || {}) as Record<string, unknown>;
      const nextSettings = { ...db.settings };

      if (typeof body.organizationName === 'string' && body.organizationName.trim()) {
        nextSettings.organizationName = body.organizationName.trim().slice(0, 180);
      }
      if (typeof body.shortName === 'string' && body.shortName.trim()) {
        nextSettings.shortName = body.shortName.trim().slice(0, 60);
      }
      if (typeof body.companySector === 'string' && body.companySector.trim()) {
        nextSettings.companySector = body.companySector.trim().slice(0, 120);
      }
      if (typeof body.activePeriod === 'string' && body.activePeriod.trim()) {
        nextSettings.activePeriod = body.activePeriod.trim().slice(0, 60);
      }
      if (body.monthlyDuesAmount !== undefined) {
        const duesAmt = Number(body.monthlyDuesAmount);
        if (!Number.isFinite(duesAmt) || duesAmt <= 0 || duesAmt > 10_000_000) {
          res.status(400).json({ error: 'Nominal iuran bulanan harus berupa angka lebih dari 0.' });
          return;
        }
        nextSettings.monthlyDuesAmount = Math.round(duesAmt);
      }
      if (body.monthlyMemberGrowthTarget !== undefined) {
        const targetNum = Math.round(Number(body.monthlyMemberGrowthTarget));
        if (!Number.isFinite(targetNum) || targetNum < 1 || targetNum > 5000) {
          res.status(400).json({
            error: 'Target pertumbuhan anggota bulanan harus antara 1 hingga 5.000 orang.',
          });
          return;
        }
        nextSettings.monthlyMemberGrowthTarget = targetNum;
      }
      if (typeof body.secretariatAddress === 'string' && body.secretariatAddress.trim()) {
        nextSettings.secretariatAddress = body.secretariatAddress.trim().slice(0, 300);
      }
      if (typeof body.officialEmail === 'string') {
        const cleanEmail = body.officialEmail.trim().slice(0, 120);
        if (!isValidEmail(cleanEmail)) {
          res.status(400).json({ error: 'Format email resmi organisasi tidak valid.' });
          return;
        }
        nextSettings.officialEmail = cleanEmail;
      }
      if (typeof body.officialPhone === 'string' && body.officialPhone.trim()) {
        nextSettings.officialPhone = body.officialPhone.trim().slice(0, 60);
      }
      if (typeof body.registrationOpen === 'boolean') {
        nextSettings.registrationOpen = body.registrationOpen;
      }
      if (typeof body.chairmanWelcomeQuote === 'string') {
        nextSettings.chairmanWelcomeQuote = body.chairmanWelcomeQuote.trim().slice(0, 1000);
      }
      if (typeof body.chairmanName === 'string' && body.chairmanName.trim()) {
        nextSettings.chairmanName = body.chairmanName.trim().slice(0, 120);
      }
      if (body.logoUrl !== undefined) {
        if (!isSafeBrandLogoUrl(body.logoUrl)) {
          res.status(400).json({
            error:
              'Format logo tidak valid. Gunakan file PNG/JPG/WebP/GIF (maks. 1,5 MB) atau URL http(s) yang sah.',
          });
          return;
        }
        nextSettings.logoUrl = body.logoUrl.trim() || '/assets/aistudio/srm_b437dc58.jpg';
      }

      if (Array.isArray(body.guestAllowedPages)) {
        const validKeys: PublicPageKey[] = [
          'beranda',
          'tentang',
          'struktur',
          'departemen',
          'berita',
          'agenda',
          'ketenagakerjaan',
          'kontak',
        ];
        const filtered = body.guestAllowedPages.filter(
          (p): p is PublicPageKey => typeof p === 'string' && validKeys.includes(p as PublicPageKey)
        );
        if (!filtered.includes('beranda')) filtered.unshift('beranda');
        nextSettings.guestAllowedPages = Array.from(new Set(filtered));
      }

      if (body.heroSlides !== undefined) {
        const sanitized = sanitizeHeroSlides(body.heroSlides);
        if (sanitized === null) {
          res.status(400).json({
            error:
              'Daftar gambar slideshow tidak valid. Pastikan setiap gambar berformat PNG/JPG/WebP/GIF atau URL http(s) yang sah.',
          });
          return;
        }
        nextSettings.heroSlides = sanitized;
      }
      if (typeof body.heroAutoPlay === 'boolean') {
        nextSettings.heroAutoPlay = body.heroAutoPlay;
      }
      if (body.heroIntervalSec !== undefined) {
        const sec = Math.round(Number(body.heroIntervalSec));
        if (!Number.isFinite(sec) || sec < 3 || sec > 20) {
          res.status(400).json({ error: 'Durasi pergantian slide harus antara 3 hingga 20 detik.' });
          return;
        }
        nextSettings.heroIntervalSec = sec;
      }
      if (body.heroMotionStyle !== undefined) {
        if (
          typeof body.heroMotionStyle !== 'string' ||
          !VALID_HERO_MOTION_STYLES.includes(body.heroMotionStyle as HeroMotionStyle)
        ) {
          res.status(400).json({ error: 'Jenis animasi gerak gambar beranda tidak valid.' });
          return;
        }
        nextSettings.heroMotionStyle = body.heroMotionStyle as HeroMotionStyle;
      }

      db.settings = nextSettings;
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Memperbarui Pengaturan Sistem',
        db.settings.organizationName
      );
      await saveDb(db);
      res.json({ settings: db.settings });
    })
  );

  app.put(
    '/api/admin/hero-slides',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const body = (req.body || {}) as Record<string, unknown>;
      const nextSettings = { ...db.settings };

      if (body.heroSlides !== undefined) {
        const sanitized = sanitizeHeroSlides(body.heroSlides);
        if (sanitized === null) {
          res.status(400).json({
            error:
              'Format gambar slide tidak valid. Gunakan PNG/JPG/WebP/GIF atau URL http(s) yang sah.',
          });
          return;
        }
        if (sanitized.length === 0) {
          res.status(400).json({ error: 'Minimal harus tersedia 1 gambar untuk tampilan beranda.' });
          return;
        }
        nextSettings.heroSlides = sanitized;
      }

      if (typeof body.heroAutoPlay === 'boolean') {
        nextSettings.heroAutoPlay = body.heroAutoPlay;
      }

      if (body.heroIntervalSec !== undefined) {
        const sec = Math.round(Number(body.heroIntervalSec));
        if (!Number.isFinite(sec) || sec < 3 || sec > 20) {
          res.status(400).json({ error: 'Durasi pergantian gambar harus antara 3 hingga 20 detik.' });
          return;
        }
        nextSettings.heroIntervalSec = sec;
      }

      if (body.heroMotionStyle !== undefined) {
        if (
          typeof body.heroMotionStyle !== 'string' ||
          !VALID_HERO_MOTION_STYLES.includes(body.heroMotionStyle as HeroMotionStyle)
        ) {
          res.status(400).json({ error: 'Pilihan efek gerak gambar tidak valid.' });
          return;
        }
        nextSettings.heroMotionStyle = body.heroMotionStyle as HeroMotionStyle;
      }

      db.settings = nextSettings;
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mengatur Slideshow Gambar Beranda',
        `${(nextSettings.heroSlides || []).length} slide · ${nextSettings.heroMotionStyle || 'kenburns'} · ${nextSettings.heroIntervalSec || 5} dtk`
      );
      await saveDb(db);
      res.json({ settings: db.settings });
    })
  );

  app.put(
    '/api/admin/member-growth-target',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const { target } = (req.body || {}) as { target?: unknown };
      const parsed = Math.round(Number(target));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5000) {
        res.status(400).json({
          error: 'Target pertumbuhan anggota bulanan harus antara 1 hingga 5.000 anggota.',
        });
        return;
      }
      db.settings = {
        ...db.settings,
        monthlyMemberGrowthTarget: parsed,
      };
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menetapkan Target Pertumbuhan Anggota',
        `${parsed} anggota/bulan`
      );
      await saveDb(db);
      res.json({ settings: db.settings });
    })
  );

  // 8. Export CSV Laporan Departemen & Anggota
  app.get(
    '/api/admin/reports/export',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const liveCountByDeptId = new Map<string, number>();
      for (const u of db.users) {
        if (isHiddenSuperAdmin(u) || u.status !== 'aktif' || !u.departmentId) continue;
        liveCountByDeptId.set(u.departmentId, (liveCountByDeptId.get(u.departmentId) || 0) + 1);
      }
      const lines = [
        'Kode,Departemen,Kategori,Status,Koordinator,Perwakilan,Jumlah Anggota,Permasalahan Utama',
        ...db.departments.map((d) =>
          [
            sanitizeCsvCell(d.code),
            sanitizeCsvCell(d.name),
            sanitizeCsvCell(d.category),
            sanitizeCsvCell(d.active ? 'Aktif' : 'Nonaktif'),
            sanitizeCsvCell(d.coordinatorName),
            sanitizeCsvCell(d.representativeName),
            liveCountByDeptId.get(d.id) || 0,
            sanitizeCsvCell(d.laborIssuesSummary),
          ].join(',')
        ),
      ];
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mengunduh Laporan CSV',
        'Rekapitulasi 24 Departemen'
      );
      await saveDb(db);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="laporan-spm-departemen.csv"');
      res.send(lines.join('\n'));
    })
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  return app;
}
