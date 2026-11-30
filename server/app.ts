import crypto from 'crypto';
import express, { Express, NextFunction, Request, Response } from 'express';
import {
  appendAuditLog,
  appendLoginLog,
  formatNow,
  getDb,
  getDbRevision,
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
import { computeKtaCertificateCode, parseKtaQrPayload } from '../src/lib/ktaCert.js';
import {
  MediaAsset,
  NewsArticle,
  NewsAttachment,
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
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim() || '';
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim() || '';
  if (tursoUrl && tursoToken) {
    return crypto
      .createHash('sha256')
      .update(`spm-session-v1|${tursoUrl}|${tursoToken}`)
      .digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const TOKEN_SECRET = resolveTokenSecret();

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
  const now = new Date();
  return `${INDONESIAN_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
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
  const year = new Date().getFullYear();
  let maxSeq = 92;
  for (const c of complaints) {
    const match = /^ADV-\d{4}-(\d+)$/i.exec(c.ticketNumber || '');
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
  if (trimmed.startsWith('/')) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (
    /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.[^;]+|vnd\.ms-excel|vnd\.ms-powerpoint|octet-stream)|text\/(plain|csv));base64,[A-Za-z0-9+/=]+$/i.test(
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
  if (trimmed.startsWith('/')) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  return false;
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
  for (const n of db.news) {
    if (
      n.imageUrl === url ||
      (n.galleryUrls || []).includes(url) ||
      (n.attachments || []).some((att) => att.url === url)
    ) {
      usages.push(`Berita: ${n.title}`);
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
}

function extractClientMeta(req: Request): { ipAddress: string; userAgent: string } {
  const fwd = req.headers['x-forwarded-for'];
  const rawIp = Array.isArray(fwd) ? fwd[0] : fwd || req.socket.remoteAddress || '127.0.0.1';
  const ipAddress = String(rawIp).split(',')[0].trim();
  const ua = String(req.headers['user-agent'] || 'Unknown');
  const compactUa = ua.length > 80 ? ua.slice(0, 80) + '...' : ua;
  return { ipAddress, userAgent: compactUa };
}

function encodeToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now() }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function decodeToken(token: string): string | null {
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
    };
    if (!parsed.uid || typeof parsed.iat !== 'number') return null;
    if (Date.now() - parsed.iat > TOKEN_TTL_MS) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const uid = decodeToken(header.slice(7));
    if (uid) {
      const db = getDb();
      const user = db.users.find((u) => u.id === uid && u.status !== 'nonaktif');
      if (user) req.authUser = user;
    }
  }
  next();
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
  const proto = Array.isArray(fwdProto)
    ? fwdProto[0]
    : (fwdProto || req.protocol || 'https').split(',')[0].trim();
  const host = req.get('host') || `localhost:${Number(process.env.PORT) || 3000}`;
  return `${proto}://${host}`;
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

export function createApiApp(): Express {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const envAppUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
      const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter(Boolean);
      const allowedGithubIo = /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin);
      const allowedVercelApp = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
      const allowedLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
      const allowedApp = Boolean(envAppUrl && origin === envAppUrl);
      const allowedExtra = extraOrigins.includes(origin);
      if (allowedGithubIo || allowedVercelApp || allowedLocal || allowedApp || allowedExtra) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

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

  app.get(
    '/api/realtime/events',
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded(true);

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

      const syncInterval = setInterval(() => {
        if (isRemoteTursoConfigured()) {
          syncFromTursoIfNeeded(true).catch(() => undefined);
        }
      }, 2500);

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
        clearInterval(syncInterval);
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
      const freshAuthUser = req.authUser
        ? db.users.find((u) => u.id === req.authUser!.id && u.status !== 'nonaktif')
        : undefined;
      const isAuthenticated = Boolean(freshAuthUser);
      const allowed = new Set<PublicPageKey>(
        db.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak']
      );

      const totalMembers = db.departments.reduce(
        (acc, d) => acc + (d.active ? d.baseMemberCount : 0),
        0
      );
      const activeDeptCount = db.departments.filter((d) => d.active).length;

      res.json({
        isAuthenticated,
        settings: db.settings,
        stats: {
          totalMembers,
          activeDepartments: activeDeptCount,
          totalDepartments: db.departments.length,
          activeOfficers: db.officers.filter((o) => o.isCurrent).length,
          resolvedCases: db.complaints.filter((c) => c.status === 'Selesai').length + 42,
        },
        officers: isAuthenticated || allowed.has('struktur') ? db.officers : [],
        departments:
          isAuthenticated || allowed.has('departemen')
            ? db.departments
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
          isAuthenticated || allowed.has('tentang')
            ? db.documents.filter((d) => !d.memberOnly)
            : [],
      });
    })
  );

  // ==========================================
  // AUTHENTICATION (ALL ATTEMPTS LOGGED)
  // ==========================================
  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded(true);
      const { identifier, password } = req.body as { identifier?: string; password?: string };
      const db = getDb();
      const meta = extractClientMeta(req);

      if (!identifier || !password) {
        appendLoginLog(db, {
          userId: 'unknown',
          identifier: identifier || '-',
          name: 'Tamu / Tidak Diketahui',
          memberId: '-',
          role: 'tamu',
          event: 'Login',
          status: 'Gagal',
          reason: 'Identitas atau kata sandi kosong',
          ...meta,
        });
        await saveDb(db);
        res.status(400).json({ error: 'Username/Email/NIK/Nomor Anggota dan kata sandi wajib diisi.' });
        return;
      }

      const needle = identifier.trim().toLowerCase();
      const user = db.users.find(
        (u) =>
          (u.username && u.username.toLowerCase() === needle) ||
          u.email.toLowerCase() === needle ||
          u.nik.toLowerCase() === needle ||
          u.memberId.toLowerCase() === needle
      );

      if (!user || !verifyPassword(password, user.password)) {
        appendLoginLog(db, {
          userId: user?.id || 'unknown',
          identifier: identifier.trim(),
          name: user?.name || 'Tidak Dikenal',
          memberId: user?.memberId || '-',
          role: user?.role || 'tamu',
          event: 'Login',
          status: 'Gagal',
          reason: user ? 'Kata sandi salah' : 'Akun tidak ditemukan',
          ...meta,
        });
        await saveDb(db);
        res
          .status(401)
          .json({ error: 'Kredensial tidak cocok. Periksa kembali Username/Email/NIK dan kata sandi Anda.' });
        return;
      }

      if (user.status === 'nonaktif') {
        appendLoginLog(db, {
          userId: user.id,
          identifier: identifier.trim(),
          name: user.name,
          memberId: user.memberId,
          role: user.role,
          event: 'Login',
          status: 'Gagal',
          reason: 'Akun keanggotaan berstatus nonaktif',
          ...meta,
        });
        await saveDb(db);
        res
          .status(403)
          .json({ error: 'Akun keanggotaan Anda berstatus nonaktif. Hubungi Sekretariat SPM.' });
        return;
      }

      const token = encodeToken(user.id);
      appendLoginLog(db, {
        userId: user.id,
        identifier: identifier.trim(),
        name: user.name,
        memberId: user.memberId,
        role: user.role,
        event: 'Login',
        status: 'Berhasil',
        reason: 'Login berhasil',
        ...meta,
      });
      appendAuditLog(db, user.name, user.role, 'Masuk ke Sistem', `Login (${meta.ipAddress})`);
      await saveDb(db);

      res.json({ token, user: stripPassword(user) });
    })
  );

  app.post(
    '/api/auth/logout',
    optionalAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const meta = extractClientMeta(req);
      if (req.authUser) {
        appendLoginLog(db, {
          userId: req.authUser.id,
          identifier: req.authUser.username || req.authUser.email,
          name: req.authUser.name,
          memberId: req.authUser.memberId,
          role: req.authUser.role,
          event: 'Logout',
          status: 'Berhasil',
          reason: 'Keluar sesi pengguna',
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
    asyncHandler(async (req, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      if (!db.settings.registrationOpen) {
        res
          .status(403)
          .json({ error: 'Pendaftaran anggota baru sedang ditutup sementara oleh Administrator.' });
        return;
      }

      const { name, nik, email, password, departmentId, positionTitle, shift, phone } =
        req.body as Partial<UserAccount>;
      const cleanName = typeof name === 'string' ? name.trim() : '';
      const cleanNik = typeof nik === 'string' ? nik.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim() : '';
      const cleanPassword = typeof password === 'string' ? password : '';

      if (!cleanName || !cleanNik || !cleanEmail || !cleanPassword || !departmentId) {
        res.status(400).json({ error: 'Nama, NIK, Email, Departemen, dan Kata Sandi wajib diisi.' });
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Format alamat email tidak valid.' });
        return;
      }
      if (cleanPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi minimal harus 6 karakter.' });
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

      const safeShift = shift && VALID_SHIFTS.includes(shift) ? shift : 'Shift 1 (Pagi)';

      const newUser: UserAccount = {
        id: uniqueId('usr'),
        memberId: generateNextMemberId(db.users),
        nik: cleanNik,
        name: cleanName,
        email: cleanEmail,
        password: hashPassword(cleanPassword),
        role: 'anggota',
        departmentId,
        positionTitle: (positionTitle && positionTitle.trim()) || 'Karyawan / Anggota SPM',
        shift: safeShift,
        phone: (phone && phone.trim()) || '-',
        joinDate: todayIso(),
        status: 'aktif',
      };

      db.users.push(newUser);
      dept.baseMemberCount += 1;

      db.dues.unshift({
        id: uniqueId('due'),
        userId: newUser.id,
        memberName: newUser.name,
        period: currentDuesPeriod(),
        amount: db.settings.monthlyDuesAmount,
        method: 'Potong Gaji (Payroll)',
        status: 'Menunggu Verifikasi',
      });

      const meta = extractClientMeta(req);
      appendLoginLog(db, {
        userId: newUser.id,
        identifier: newUser.email,
        name: newUser.name,
        memberId: newUser.memberId,
        role: newUser.role,
        event: 'Login',
        status: 'Berhasil',
        reason: 'Pendaftaran & login perdana',
        ...meta,
      });
      appendAuditLog(
        db,
        newUser.name,
        'anggota',
        'Pendaftaran Anggota Baru',
        `${newUser.memberId} (${dept?.name || departmentId})`
      );
      await saveDb(db);

      const token = encodeToken(newUser.id);
      res.status(201).json({ token, user: stripPassword(newUser) });
    })
  );

  app.get(
    '/api/auth/me',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = db.users.find((u) => u.id === req.authUser!.id && u.status !== 'nonaktif');
      if (!user) {
        res.status(401).json({ error: 'Sesi login tidak valid atau akun sedang nonaktif.' });
        return;
      }
      res.json({ user: stripPassword(user) });
    })
  );

  // ==========================================
  // PUBLIC INTERACTIONS (EVENTS RSVP REQUIRES LOGIN)
  // ==========================================
  app.post(
    '/api/public/events/:id/register',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const evt = db.events.find((e) => e.id === req.params.id);
      if (!evt) {
        res.status(404).json({ error: 'Agenda kegiatan tidak ditemukan.' });
        return;
      }

      if (evt.status === 'selesai') {
        res.status(400).json({ error: 'Pendaftaran untuk kegiatan ini sudah ditutup.' });
        return;
      }

      const totalRegistered = evt.registeredUserIds.length + evt.registeredGuests.length;
      if (totalRegistered >= evt.quota) {
        res.status(400).json({ error: 'Kuota peserta kegiatan sudah penuh.' });
        return;
      }

      const user = req.authUser!;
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

  app.post(
    '/api/public/contact',
    asyncHandler(async (req, res) => {
      const { name, email, department, subject, message } = req.body as Record<string, string>;
      const cleanName = typeof name === 'string' ? name.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim() : '';
      const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
      const cleanMessage = typeof message === 'string' ? message.trim() : '';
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
        department: (department && department.trim()) || 'Umum / Eksternal',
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
    '/api/portal/workspace',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
      const user = db.users.find((u) => u.id === req.authUser!.id && u.status !== 'nonaktif');
      if (!user) {
        res.status(401).json({ error: 'Sesi login tidak valid atau akun sedang nonaktif.' });
        return;
      }
      const isStaff = user.role === 'pengurus' || user.role === 'admin';
      const departmentAspirations = db.aspirations.map((a) =>
        a.isAnonymous && !isStaff && a.userId !== user.id
          ? { ...a, userId: 'anon', authorName: 'Anggota (Anonim)' }
          : a
      );

      res.json({
        user: stripPassword(user),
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
        documents: db.documents,
        myDues: db.dues.filter((d) => d.userId === user.id),
        notifications: db.notifications.filter((n) => n.userId === 'all' || n.userId === user.id),
      });
    })
  );

  app.put(
    '/api/portal/profile',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const user = db.users.find((u) => u.id === req.authUser!.id);
      if (!user) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }

      const { name, phone, shift, positionTitle, departmentId } =
        req.body as Partial<UserAccount>;
      if (name !== undefined) {
        const trimmedName = String(name).trim();
        if (!trimmedName) {
          res.status(400).json({ error: 'Nama lengkap tidak boleh kosong.' });
          return;
        }
        user.name = trimmedName;
      }
      if (phone !== undefined) user.phone = String(phone).trim() || '-';
      if (shift !== undefined) {
        if (!VALID_SHIFTS.includes(shift)) {
          res.status(400).json({ error: 'Pilihan shift kerja tidak valid.' });
          return;
        }
        user.shift = shift;
      }
      if (positionTitle !== undefined) {
        user.positionTitle = String(positionTitle).trim() || user.positionTitle;
      }
      if (departmentId !== undefined) {
        const newDept = db.departments.find((d) => d.id === departmentId && d.active);
        if (!newDept) {
          res
            .status(400)
            .json({ error: 'Departemen yang dipilih tidak ditemukan atau nonaktif.' });
          return;
        }
        const prevDeptId = user.departmentId;
        if (prevDeptId !== departmentId) {
          if (user.status === 'aktif') {
            const oldDept = db.departments.find((d) => d.id === prevDeptId);
            if (oldDept) oldDept.baseMemberCount = Math.max(0, oldDept.baseMemberCount - 1);
            newDept.baseMemberCount += 1;
          }
          user.departmentId = departmentId;
        }
      }

      appendAuditLog(db, user.name, user.role, 'Memperbarui Profil Saya', user.memberId);
      await saveDb(db);
      res.json({ user: stripPassword(user) });
    })
  );

  app.post(
    '/api/portal/aspirations',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.authUser!;
      const { departmentId, title, content, isAnonymous } = req.body as {
        departmentId?: string;
        title?: string;
        content?: string;
        isAnonymous?: boolean;
      };
      const cleanTitle = typeof title === 'string' ? title.trim() : '';
      const cleanContent = typeof content === 'string' ? content.trim() : '';
      if (!cleanTitle || !cleanContent) {
        res.status(400).json({ error: 'Judul dan uraian aspirasi wajib diisi.' });
        return;
      }
      const targetDeptId = departmentId || user.departmentId;
      const dept = db.departments.find((d) => d.id === targetDeptId);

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
      const db = getDb();
      const user = req.authUser!;
      const { category, urgency, subject, chronology, departmentId } = req.body as {
        category?:
          | 'Upah & Lembur'
          | 'Keselamatan Kerja (K3)'
          | 'Status Kerja & Mutasi'
          | 'Disiplin & SP'
          | 'Lainnya';
        urgency?: 'Normal' | 'Tinggi' | 'Mendesak';
        subject?: string;
        chronology?: string;
        departmentId?: string;
      };
      const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
      const cleanChronology = typeof chronology === 'string' ? chronology.trim() : '';
      if (!cleanSubject || !cleanChronology) {
        res.status(400).json({ error: 'Subjek dan kronologi pengaduan wajib diisi.' });
        return;
      }
      const targetDeptId = departmentId || user.departmentId;
      const dept = db.departments.find((d) => d.id === targetDeptId);
      const ticketNum = generateNextComplaintTicket(db.complaints);

      const item = {
        id: uniqueId('cmp'),
        ticketNumber: ticketNum,
        userId: user.id,
        authorName: user.name,
        departmentId: targetDeptId,
        departmentName: dept ? dept.name : 'Umum',
        category: category || 'Lainnya',
        urgency: urgency || 'Normal',
        subject: cleanSubject,
        chronology: cleanChronology,
        createdAt: todayIso(),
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
      const db = getDb();
      const user = req.authUser!;
      const { topic, text } = req.body as { topic?: string; text?: string };
      const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
      const cleanText = typeof text === 'string' ? text.trim() : '';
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
      const db = getDb();
      const user = req.authUser!;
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
      const { text } = req.body as { text?: string };
      const cleanText = typeof text === 'string' ? text.trim() : '';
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
      const db = getDb();
      const user = req.authUser!;
      if (user.status !== 'aktif') {
        res.status(403).json({
          error: 'Hanya anggota dengan status keanggotaan aktif yang dapat memberikan suara.',
        });
        return;
      }
      const poll = db.polls.find((p) => p.id === req.params.id);
      if (!poll) {
        res.status(404).json({ error: 'Polling tidak ditemukan.' });
        return;
      }
      if (!poll.active) {
        res.status(400).json({ error: 'Periode voting ini telah ditutup.' });
        return;
      }
      if (poll.deadline && /^\d{4}-\d{2}-\d{2}$/.test(poll.deadline) && poll.deadline < todayIso()) {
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
      const db = getDb();
      const user = req.authUser!;
      const { topic, title, content } = req.body as {
        topic?: 'PKB & Regulasi' | 'K3 & Lingkungan Kerja' | 'Kesejahteraan' | 'Umum';
        title?: string;
        content?: string;
      };
      const cleanTitle = typeof title === 'string' ? title.trim() : '';
      const cleanContent = typeof content === 'string' ? content.trim() : '';
      if (!cleanTitle || !cleanContent) {
        res.status(400).json({ error: 'Judul dan isi diskusi wajib diisi.' });
        return;
      }
      const dept = db.departments.find((d) => d.id === user.departmentId);
      const thread = {
        id: uniqueId('frm'),
        authorId: user.id,
        authorName: user.name,
        departmentName: dept ? dept.name : 'Umum',
        topic: topic || 'Umum',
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
      const db = getDb();
      const user = req.authUser!;
      const thread = db.forumThreads.find((t) => t.id === req.params.id);
      if (!thread) {
        res.status(404).json({ error: 'Topik diskusi tidak ditemukan.' });
        return;
      }
      const { content } = req.body as { content?: string };
      const cleanContent = typeof content === 'string' ? content.trim() : '';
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

  app.post(
    '/api/portal/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const notif = db.notifications.find((n) => n.id === req.params.id);
      if (notif && !notif.readBy.includes(req.authUser!.id)) {
        notif.readBy.push(req.authUser!.id);
        await saveDb(db);
      }
      res.json({ ok: true });
    })
  );

  app.post('/api/portal/chatbot', requireAuth, async (req: AuthedRequest, res) => {
    const { message, history } = req.body as {
      message?: string;
      history?: ChatTurn[];
    };
    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      return;
    }
    try {
      const db = getDb();
      const result = await askSpmAssistant(
        db,
        req.authUser!,
        message,
        Array.isArray(history) ? history : []
      );
      res.json(result);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi Asisten AI SPM.';
      const status = errMsg.includes('belum dikonfigurasi') ? 503 : 500;
      res.status(status).json({ error: errMsg });
    }
  });

  app.post(
    '/api/kta/verify',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const { qrPayload } = req.body as { qrPayload?: string };
      if (!qrPayload || typeof qrPayload !== 'string' || !qrPayload.trim()) {
        res.status(400).json({ error: 'Data QR Code atau Nomor KTA tidak boleh kosong.' });
        return;
      }

      const db = getDb();
      const { memberId, certCode } = parseKtaQrPayload(qrPayload);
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

      const expectedCert = computeKtaCertificateCode(targetUser);
      const dept = db.departments.find((d) => d.id === targetUser.departmentId);
      const latestDues = db.dues.find((d) => d.userId === targetUser.id);
      const certMatches = !certCode || certCode.toUpperCase() === expectedCert.toUpperCase();
      const isActive = targetUser.status === 'aktif';
      const isStaffCaller = req.authUser!.role === 'pengurus' || req.authUser!.role === 'admin';
      const isSelfLookup = targetUser.id === req.authUser!.id;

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

      res.json({
        valid,
        statusLabel,
        reason,
        verifiedAt,
        certificateCode: expectedCert,
        member: {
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
        },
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
      const staffUser = db.users.find(
        (u) =>
          u.id === req.authUser!.id &&
          u.status !== 'nonaktif' &&
          (u.role === 'pengurus' || u.role === 'admin')
      );
      if (!staffUser) {
        res
          .status(403)
          .json({ error: 'Akses ditolak. Fitur ini khusus Pengurus dan Administrator.' });
        return;
      }
      const viewerIsOwnerAdmin = isHiddenSuperAdmin(staffUser);
      const visibleUsers = db.users.filter((u) => !isHiddenSuperAdmin(u)).map(stripPassword);
      const visibleAuditLogs = viewerIsOwnerAdmin
        ? db.auditLogs
        : db.auditLogs.filter(
            (log) =>
              log.actorName?.toLowerCase() !== 'administrator' &&
              !String(log.target || '').includes('SPM-ADM-0000')
          );
      const visibleLoginLogs = viewerIsOwnerAdmin
        ? db.loginLogs || []
        : (db.loginLogs || []).filter(
            (log) =>
              log.userId !== 'usr-superadmin' &&
              log.identifier?.toLowerCase() !== 'administrator' &&
              log.memberId?.toUpperCase() !== 'SPM-ADM-0000' &&
              log.name?.toLowerCase() !== 'administrator'
          );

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
      const db = getDb();
      const { name, nik, email, password, role, departmentId, positionTitle, shift, phone, status } =
        req.body as Partial<UserAccount>;
      const cleanName = typeof name === 'string' ? name.trim() : '';
      const cleanNik = typeof nik === 'string' ? nik.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim() : '';

      if (!cleanName || !cleanNik || !cleanEmail || !departmentId) {
        res.status(400).json({ error: 'Nama, NIK, Email, dan Departemen wajib diisi.' });
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Format alamat email tidak valid.' });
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

      const rawPassword =
        typeof password === 'string' && password.trim() ? password.trim() : 'anggota123';
      if (rawPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
        return;
      }

      const validRoles: UserAccount['role'][] = ['anggota', 'pengurus', 'admin'];
      const targetRole =
        req.authUser!.role === 'admin' && role && validRoles.includes(role) ? role : 'anggota';
      const validStatuses: UserAccount['status'][] = ['aktif', 'nonaktif', 'pending'];
      const targetStatus = status && validStatuses.includes(status) ? status : 'aktif';

      const safeShift = shift && VALID_SHIFTS.includes(shift) ? shift : 'Shift 1 (Pagi)';

      const newUser: UserAccount = {
        id: uniqueId('usr'),
        memberId: generateNextMemberId(db.users),
        nik: cleanNik,
        name: cleanName,
        email: cleanEmail,
        password: hashPassword(rawPassword),
        role: targetRole,
        departmentId,
        positionTitle: (positionTitle && positionTitle.trim()) || 'Karyawan',
        shift: safeShift,
        phone: (phone && phone.trim()) || '-',
        joinDate: todayIso(),
        status: targetStatus,
      };
      db.users.push(newUser);
      if (targetStatus === 'aktif') {
        dept.baseMemberCount += 1;
      }
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menambah Anggota Baru',
        `${newUser.name} (${newUser.memberId})`
      );
      await saveDb(db);
      res.status(201).json({ user: stripPassword(newUser) });
    })
  );

  app.put(
    '/api/admin/users/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target || (isHiddenSuperAdmin(target) && !isHiddenSuperAdmin(req.authUser))) {
        res.status(404).json({ error: 'Anggota tidak ditemukan.' });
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
      } = req.body as Partial<UserAccount> & { newPassword?: string };
      const prevDeptId = target.departmentId;
      const prevStatus = target.status;
      const prevRole = target.role;

      if (email !== undefined) {
        const cleanEmail = String(email).trim();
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
        const cleanNik = String(nik).trim();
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

      if (username !== undefined) {
        const cleanUsername = String(username).trim();
        if (cleanUsername) {
          if (cleanUsername.toLowerCase() === 'administrator' && !isHiddenSuperAdmin(target)) {
            res.status(400).json({ error: 'Username tersebut tidak dapat digunakan.' });
            return;
          }
          const usernameTaken = db.users.some(
            (u) => u.id !== target.id && u.username?.toLowerCase() === cleanUsername.toLowerCase()
          );
          if (usernameTaken) {
            res.status(409).json({ error: 'Username sudah digunakan oleh akun lain.' });
            return;
          }
        }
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
        if (cleanNewPass.length < 6) {
          res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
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

      if (name !== undefined && String(name).trim()) target.name = String(name).trim();
      if (nik !== undefined && String(nik).trim()) target.nik = String(nik).trim();
      if (email !== undefined && String(email).trim()) target.email = String(email).trim();
      if (username !== undefined) {
        const cleanUsername = String(username).trim();
        target.username = cleanUsername || undefined;
      }
      if (departmentId !== undefined) target.departmentId = departmentId;
      if (positionTitle !== undefined) {
        target.positionTitle = String(positionTitle).trim() || target.positionTitle;
      }
      if (shift !== undefined) target.shift = shift;
      if (phone !== undefined) target.phone = String(phone).trim() || '-';
      if (status !== undefined) target.status = status;
      if (role !== undefined && req.authUser!.role === 'admin') target.role = role;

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
      res.json({ user: stripPassword(target) });
    })
  );

  app.delete(
    '/api/admin/users/:id',
    requireAdmin,
    asyncHandler(async (req: AuthedRequest, res) => {
      await syncFromTursoIfNeeded(true);
      const db = getDb();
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
      const db = getDb();
      const body = req.body as {
        userIds?: unknown;
        status?: UserAccount['status'];
        departmentId?: string;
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
      if (!hasStatusUpdate && !hasDeptUpdate) {
        res.status(400).json({ error: 'Tentukan status atau departemen yang ingin diterapkan.' });
        return;
      }

      if (hasStatusUpdate) {
        const validStatuses: UserAccount['status'][] = ['aktif', 'nonaktif', 'pending'];
        if (!body.status || !validStatuses.includes(body.status)) {
          res.status(400).json({ error: 'Status keanggotaan tidak valid.' });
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
        updatedUsers.push(stripPassword(user));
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

  // 2. Manajemen Pengurus
  app.post(
    '/api/admin/officers',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const body = req.body;
      const cleanName = typeof body.name === 'string' ? body.name.trim() : '';
      const cleanPosition = typeof body.position === 'string' ? body.position.trim() : '';
      if (!cleanName || !cleanPosition) {
        res.status(400).json({ error: 'Nama dan jabatan pengurus wajib diisi.' });
        return;
      }
      const officer = {
        id: uniqueId('off'),
        name: cleanName,
        position: cleanPosition,
        division: typeof body.division === 'string' ? body.division.trim() : '',
        period: (typeof body.period === 'string' && body.period.trim()) || db.settings.activePeriod,
        isCurrent: body.isCurrent ?? true,
        responsibilities: typeof body.responsibilities === 'string' ? body.responsibilities.trim() : '',
        email: (typeof body.email === 'string' && body.email.trim()) || 'pengurus@spmfarmasi.or.id',
        orderIndex: db.officers.length + 1,
      };
      db.officers.push(officer);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menambah Pengurus Organisasi',
        `${officer.name} (${officer.position})`
      );
      await saveDb(db);
      res.status(201).json({ officer });
    })
  );

  app.delete(
    '/api/admin/officers/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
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
  app.post(
    '/api/admin/departments',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const body = req.body;
      const cleanName = typeof body.name === 'string' ? body.name.trim() : '';
      const cleanCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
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
      const dept = {
        id: uniqueId('dept'),
        code: cleanCode,
        name: cleanName,
        category: (typeof body.category === 'string' && body.category.trim()) || 'Operasional & Produksi',
        coordinatorName: (typeof body.coordinatorName === 'string' && body.coordinatorName.trim()) || 'Belum Ditentukan',
        coordinatorPhone: (typeof body.coordinatorPhone === 'string' && body.coordinatorPhone.trim()) || '-',
        representativeName: (typeof body.representativeName === 'string' && body.representativeName.trim()) || 'Belum Ditentukan',
        baseMemberCount: Math.round(rawCount),
        active: true,
        description: typeof body.description === 'string' ? body.description.trim() : '',
        workPrograms: Array.isArray(body.workPrograms) ? body.workPrograms : [],
        laborIssuesSummary:
          (typeof body.laborIssuesSummary === 'string' && body.laborIssuesSummary.trim()) ||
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
      const db = getDb();
      const dept = db.departments.find((d) => d.id === req.params.id);
      if (!dept) {
        res.status(404).json({ error: 'Departemen tidak ditemukan.' });
        return;
      }
      const b = req.body;
      if (b.name !== undefined) {
        const cleanName = typeof b.name === 'string' ? b.name.trim() : '';
        if (!cleanName) {
          res.status(400).json({ error: 'Nama departemen tidak boleh kosong.' });
          return;
        }
        dept.name = cleanName;
      }
      if (b.code !== undefined) {
        const cleanCode = typeof b.code === 'string' ? b.code.trim().toUpperCase() : '';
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
      if (b.category !== undefined) dept.category = b.category;
      if (b.coordinatorName !== undefined) dept.coordinatorName = String(b.coordinatorName).trim() || dept.coordinatorName;
      if (b.coordinatorPhone !== undefined) dept.coordinatorPhone = String(b.coordinatorPhone).trim() || '-';
      if (b.representativeName !== undefined) dept.representativeName = String(b.representativeName).trim() || dept.representativeName;
      if (b.active !== undefined) dept.active = Boolean(b.active);
      if (b.description !== undefined) dept.description = b.description;
      if (b.laborIssuesSummary !== undefined) dept.laborIssuesSummary = b.laborIssuesSummary;
      if (Array.isArray(b.workPrograms)) dept.workPrograms = b.workPrograms;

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

  // 4. Manajemen Aspirasi & Pengaduan
  app.put(
    '/api/admin/aspirations/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const asp = db.aspirations.find((a) => a.id === req.params.id);
      if (!asp) {
        res.status(404).json({ error: 'Aspirasi tidak ditemukan.' });
        return;
      }
      if (req.body.status) asp.status = req.body.status;
      if (req.body.officialResponse !== undefined) {
        asp.officialResponse = req.body.officialResponse;
      }
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Menanggapi Aspirasi',
        `${asp.title} → ${asp.status}`
      );
      await saveDb(db);
      res.json({ aspiration: asp });
    })
  );

  app.put(
    '/api/admin/complaints/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const cmp = db.complaints.find((c) => c.id === req.params.id);
      if (!cmp) {
        res.status(404).json({ error: 'Pengaduan tidak ditemukan.' });
        return;
      }
      if (req.body.status) cmp.status = req.body.status;
      if (req.body.assignedOfficer !== undefined) cmp.assignedOfficer = req.body.assignedOfficer;
      if (req.body.resolutionNotes !== undefined) cmp.resolutionNotes = req.body.resolutionNotes;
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

  // 5. Manajemen Voting, Kegiatan, Dokumen, Berita, Pengumuman
  app.post(
    '/api/admin/polls',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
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
      const cleanTitle = typeof title === 'string' ? title.trim() : '';
      const rawOptions = Array.isArray(options)
        ? options.map((lbl) => String(lbl).trim()).filter(Boolean)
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
        description: typeof description === 'string' ? description.trim() : '',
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
        const cleanTitle = typeof b.title === 'string' ? b.title.trim() : '';
        if (!cleanTitle) {
          res.status(400).json({ error: 'Judul voting tidak boleh kosong.' });
          return;
        }
        poll.title = cleanTitle;
      }
      if (b.description !== undefined) {
        poll.description = typeof b.description === 'string' ? b.description.trim() : '';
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
            label: typeof item?.label === 'string' ? item.label.trim() : '',
          }))
          .filter((item) => item.label.length > 0);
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

  app.post(
    '/api/admin/events',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const b = req.body;
      const cleanTitle = typeof b.title === 'string' ? b.title.trim() : '';
      const cleanDate = typeof b.date === 'string' ? b.date.trim() : '';
      if (!cleanTitle || !cleanDate) {
        res.status(400).json({ error: 'Judul dan tanggal kegiatan wajib diisi.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        res.status(400).json({ error: 'Format tanggal kegiatan harus YYYY-MM-DD.' });
        return;
      }
      const safeQuota = Math.max(1, Math.min(10000, Math.round(Number(b.quota) || 100)));
      const evt = {
        id: uniqueId('evt'),
        title: cleanTitle,
        category: b.category || 'Rapat Anggota',
        date: cleanDate,
        time: (typeof b.time === 'string' && b.time.trim()) || '09:00 – 12:00 WIB',
        location: (typeof b.location === 'string' && b.location.trim()) || 'Sekretariat SPM',
        description: typeof b.description === 'string' ? b.description.trim() : '',
        quota: safeQuota,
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

  app.delete(
    '/api/admin/events/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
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
      const db = getDb();
      const b = req.body as Partial<NewsArticle>;
      const title = typeof b.title === 'string' ? b.title.trim() : '';
      const content = typeof b.content === 'string' ? b.content.trim() : '';
      if (!title || !content) {
        res.status(400).json({ error: 'Judul dan isi berita wajib diisi.' });
        return;
      }

      const galleryUrls = Array.isArray(b.galleryUrls)
        ? b.galleryUrls.filter((u): u is string => isSafeNewsAssetUrl(u)).slice(0, 6)
        : [];
      const attachments = sanitizeNewsAttachments(b.attachments);
      const tags = Array.isArray(b.tags)
        ? b.tags
            .map((t) => String(t).trim())
            .filter(Boolean)
            .slice(0, 8)
        : [];

      const article: NewsArticle = {
        id: uniqueId('news'),
        title,
        category: b.category || 'Berita Organisasi',
        summary:
          typeof b.summary === 'string' && b.summary.trim()
            ? b.summary.trim()
            : content.slice(0, 140) + '...',
        content,
        author:
          typeof b.author === 'string' && b.author.trim() ? b.author.trim() : req.authUser!.name,
        publishedAt:
          typeof b.publishedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.publishedAt)
            ? b.publishedAt
            : todayIso(),
        readTime: `${Math.max(2, Math.ceil(content.length / 600))} mnt baca`,
        imageUrl: isSafeNewsAssetUrl(b.imageUrl) ? b.imageUrl.trim() : undefined,
        imageCaption:
          typeof b.imageCaption === 'string' && b.imageCaption.trim()
            ? b.imageCaption.trim()
            : undefined,
        galleryUrls: galleryUrls.length > 0 ? galleryUrls : undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        location:
          typeof b.location === 'string' && b.location.trim() ? b.location.trim() : undefined,
        departmentScope:
          typeof b.departmentScope === 'string' && b.departmentScope.trim()
            ? b.departmentScope.trim()
            : undefined,
        sourceName:
          typeof b.sourceName === 'string' && b.sourceName.trim() ? b.sourceName.trim() : undefined,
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
      const db = getDb();
      const idx = db.news.findIndex((n) => n.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Artikel berita tidak ditemukan.' });
        return;
      }

      const existing = db.news[idx];
      const b = req.body as Partial<NewsArticle>;
      const title = typeof b.title === 'string' ? b.title.trim() : existing.title;
      const content = typeof b.content === 'string' ? b.content.trim() : existing.content;
      if (!title || !content) {
        res.status(400).json({ error: 'Judul dan isi berita wajib diisi.' });
        return;
      }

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
                .map((t) => String(t).trim())
                .filter(Boolean)
                .slice(0, 8)
            : []
          : existing.tags || [];

      const updated: NewsArticle = {
        ...existing,
        title,
        category: b.category || existing.category,
        summary:
          b.summary !== undefined
            ? typeof b.summary === 'string' && b.summary.trim()
              ? b.summary.trim()
              : content.slice(0, 140) + '...'
            : existing.summary,
        content,
        author:
          typeof b.author === 'string' && b.author.trim() ? b.author.trim() : existing.author,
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
              ? b.imageCaption.trim()
              : undefined
            : existing.imageCaption,
        galleryUrls: nextGallery.length > 0 ? nextGallery : undefined,
        attachments: nextAttachments.length > 0 ? nextAttachments : undefined,
        location:
          b.location !== undefined
            ? typeof b.location === 'string' && b.location.trim()
              ? b.location.trim()
              : undefined
            : existing.location,
        departmentScope:
          b.departmentScope !== undefined
            ? typeof b.departmentScope === 'string' && b.departmentScope.trim()
              ? b.departmentScope.trim()
              : undefined
            : existing.departmentScope,
        sourceName:
          b.sourceName !== undefined
            ? typeof b.sourceName === 'string' && b.sourceName.trim()
              ? b.sourceName.trim()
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

  app.post(
    '/api/admin/announcements',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const { title, content, priority } = req.body;
      const cleanTitle = typeof title === 'string' ? title.trim() : '';
      const cleanContent = typeof content === 'string' ? content.trim() : '';
      if (!cleanTitle || !cleanContent) {
        res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
        return;
      }
      const ann = {
        id: uniqueId('ann'),
        title: cleanTitle,
        content: cleanContent,
        priority: priority === 'penting' ? ('penting' as const) : ('reguler' as const),
        publishedAt: todayIso(),
        active: true,
      };
      db.announcements.unshift(ann);
      db.notifications.unshift({
        id: uniqueId('not'),
        userId: 'all',
        title: cleanTitle,
        message: cleanContent,
        createdAt: formatNow().slice(0, 16),
        readBy: [],
      });
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Membuat Pengumuman', cleanTitle);
      await saveDb(db);
      res.status(201).json({ announcement: ann });
    })
  );

  app.put(
    '/api/admin/announcements/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const ann = db.announcements.find((a) => a.id === req.params.id);
      if (!ann) {
        res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
        return;
      }
      const b = req.body as {
        title?: unknown;
        content?: unknown;
        priority?: unknown;
        active?: unknown;
      };
      let changed = false;
      if (b.title !== undefined) {
        const cleanTitle = typeof b.title === 'string' ? b.title.trim() : '';
        if (!cleanTitle) {
          res.status(400).json({ error: 'Judul pengumuman tidak boleh kosong.' });
          return;
        }
        ann.title = cleanTitle;
        changed = true;
      }
      if (b.content !== undefined) {
        const cleanContent = typeof b.content === 'string' ? b.content.trim() : '';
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
      if (changed) {
        appendAuditLog(
          db,
          req.authUser!.name,
          req.authUser!.role,
          'Memperbarui Pengumuman',
          `${ann.title} (${ann.active ? 'Aktif' : 'Nonaktif'})`
        );
        await saveDb(db);
      }
      res.json({ announcement: ann });
    })
  );

  app.post(
    '/api/admin/documents',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const b = req.body;
      const cleanTitle = typeof b.title === 'string' ? b.title.trim() : '';
      const cleanSummary = typeof b.summary === 'string' ? b.summary.trim() : '';
      if (!cleanTitle || !cleanSummary) {
        res.status(400).json({ error: 'Judul dan ringkasan dokumen wajib diisi.' });
        return;
      }
      const doc = {
        id: uniqueId('doc'),
        title: cleanTitle,
        category: (typeof b.category === 'string' && b.category.trim()) || 'Notulen Rapat',
        version: (typeof b.version === 'string' && b.version.trim()) || 'v1.0',
        updatedAt: todayIso(),
        fileSize: (typeof b.fileSize === 'string' && b.fileSize.trim()) || '540 KB',
        summary: cleanSummary,
        contentPreview:
          (typeof b.contentPreview === 'string' && b.contentPreview.trim()) || cleanSummary,
        memberOnly: b.memberOnly ?? true,
      };
      db.documents.unshift(doc);
      appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menambahkan Dokumen', doc.title);
      await saveDb(db);
      res.status(201).json({ document: doc });
    })
  );

  app.delete(
    '/api/admin/documents/:id',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const idx = db.documents.findIndex((d) => d.id === req.params.id);
      if (idx !== -1) {
        const [rem] = db.documents.splice(idx, 1);
        appendAuditLog(db, req.authUser!.name, req.authUser!.role, 'Menghapus Dokumen', rem.title);
        await saveDb(db);
      }
      res.json({ ok: true });
    })
  );

  // 5b. Galeri Media & Aset Dokumen
  app.post(
    '/api/admin/media',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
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

  // 6. Manajemen Keuangan
  app.post(
    '/api/admin/finance',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const { date, type, category, description, amount } = req.body as {
        date?: string;
        type?: string;
        category?: string;
        description?: string;
        amount?: unknown;
      };
      const cleanDesc = typeof description === 'string' ? description.trim() : '';
      const numAmount = Number(amount);
      if (!cleanDesc || !Number.isFinite(numAmount) || numAmount <= 0) {
        res
          .status(400)
          .json({ error: 'Keterangan dan nominal transaksi lebih dari 0 wajib diisi.' });
        return;
      }
      const safeDate =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayIso();
      const entry = {
        id: uniqueId('fin'),
        date: safeDate,
        type: type === 'pemasukan' ? ('pemasukan' as const) : ('pengeluaran' as const),
        category: (typeof category === 'string' && category.trim()) || 'Operasional Sekretariat',
        description: cleanDesc,
        amount: Math.round(numAmount),
        recordedBy: req.authUser!.name,
      };
      db.financeEntries.unshift(entry);
      appendAuditLog(
        db,
        req.authUser!.name,
        req.authUser!.role,
        'Mencatat Transaksi Keuangan',
        `${entry.type.toUpperCase()} Rp ${entry.amount.toLocaleString('id-ID')}`
      );
      await saveDb(db);
      res.status(201).json({ entry });
    })
  );

  // 7. Pengaturan Sistem (Admin)
  app.put(
    '/api/admin/settings',
    requireAdmin,
    asyncHandler(async (req: AuthedRequest, res) => {
      const db = getDb();
      const body = (req.body || {}) as Record<string, unknown>;
      const nextSettings = { ...db.settings };

      if (typeof body.organizationName === 'string' && body.organizationName.trim()) {
        nextSettings.organizationName = body.organizationName.trim();
      }
      if (typeof body.shortName === 'string' && body.shortName.trim()) {
        nextSettings.shortName = body.shortName.trim();
      }
      if (typeof body.companySector === 'string' && body.companySector.trim()) {
        nextSettings.companySector = body.companySector.trim();
      }
      if (typeof body.activePeriod === 'string' && body.activePeriod.trim()) {
        nextSettings.activePeriod = body.activePeriod.trim();
      }
      if (body.monthlyDuesAmount !== undefined) {
        const duesAmt = Number(body.monthlyDuesAmount);
        if (!Number.isFinite(duesAmt) || duesAmt <= 0) {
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
        nextSettings.secretariatAddress = body.secretariatAddress.trim();
      }
      if (typeof body.officialEmail === 'string') {
        const cleanEmail = body.officialEmail.trim();
        if (!isValidEmail(cleanEmail)) {
          res.status(400).json({ error: 'Format email resmi organisasi tidak valid.' });
          return;
        }
        nextSettings.officialEmail = cleanEmail;
      }
      if (typeof body.officialPhone === 'string' && body.officialPhone.trim()) {
        nextSettings.officialPhone = body.officialPhone.trim();
      }
      if (typeof body.registrationOpen === 'boolean') {
        nextSettings.registrationOpen = body.registrationOpen;
      }
      if (typeof body.chairmanWelcomeQuote === 'string') {
        nextSettings.chairmanWelcomeQuote = body.chairmanWelcomeQuote.trim();
      }
      if (typeof body.chairmanName === 'string' && body.chairmanName.trim()) {
        nextSettings.chairmanName = body.chairmanName.trim();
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
    '/api/admin/member-growth-target',
    requireStaff,
    asyncHandler(async (req: AuthedRequest, res) => {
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
      const db = getDb();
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
            d.baseMemberCount,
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

  return app;
}
