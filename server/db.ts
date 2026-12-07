import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient, type Client, type InStatement } from '@libsql/client';
import { MediaAsset, SpmDatabase, UserAccount, PublicUser, LoginLog } from '../src/types/spm.js';
import { ensureAnnualBipartitCycle } from './bipartitHistory.js';
import { createInitialPkbPeriods, createSeedDatabase } from './seedData.js';
import {
  PKB_2026_CLAUSES,
  PKB_2026_EFFECTIVE_DATE,
  PKB_2026_HIGHLIGHTS,
  PKB_2026_PAGES,
  PKB_2026_PDF_NAME,
  PKB_2026_PDF_URL,
  PKB_2026_REGISTRATION_NUMBER,
  PKB_2026_SUMMARY,
  PKB_2026_TITLE,
} from '../src/data/pkb2026Pages.js';
import {
  PKB_2024_CLAUSES,
  PKB_2024_EFFECTIVE_DATE,
  PKB_2024_HIGHLIGHTS,
  PKB_2024_PAGES,
  PKB_2024_PDF_NAME,
  PKB_2024_PDF_URL,
  PKB_2024_REGISTRATION_NUMBER,
  PKB_2024_SUMMARY,
  PKB_2024_TITLE,
} from '../src/data/pkb2024Pages.js';

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'spm-data')
  : path.resolve(process.cwd(), 'data');
const LEGACY_JSON_FILE = path.join(DATA_DIR, 'spm-database.json');
const LOCAL_LIBSQL_FILE = path.join(DATA_DIR, 'spm-turso.db');

type CollectionKey = Exclude<keyof SpmDatabase, 'settings'>;

const COLLECTION_TABLES: ReadonlyArray<{ key: CollectionKey; table: string }> = [
  { key: 'users', table: 'spm_users' },
  { key: 'officers', table: 'spm_officers' },
  { key: 'departments', table: 'spm_departments' },
  { key: 'news', table: 'spm_news' },
  { key: 'events', table: 'spm_events' },
  { key: 'announcements', table: 'spm_announcements' },
  { key: 'aspirations', table: 'spm_aspirations' },
  { key: 'complaints', table: 'spm_complaints' },
  { key: 'consultations', table: 'spm_consultations' },
  { key: 'polls', table: 'spm_polls' },
  { key: 'forumThreads', table: 'spm_forum_threads' },
  { key: 'documents', table: 'spm_documents' },
  { key: 'pkbPeriods', table: 'spm_pkb_periods' },
  { key: 'mediaAssets', table: 'spm_media_assets' },
  { key: 'dues', table: 'spm_dues' },
  { key: 'financeEntries', table: 'spm_finance_entries' },
  { key: 'notifications', table: 'spm_notifications' },
  { key: 'contactMessages', table: 'spm_contact_messages' },
  { key: 'auditLogs', table: 'spm_audit_logs' },
  { key: 'loginLogs', table: 'spm_login_logs' },
];

const SETTINGS_TABLE = 'spm_settings';
const SYNC_STATE_TABLE = 'spm_sync_state';
const SYNC_STATE_ID = 'global';

export interface DbUpdateEvent {
  type: 'db:updated';
  revision: number;
  scopes: string[];
  at: string;
}

type DbUpdateListener = (event: DbUpdateEvent) => void;

let clientInstance: Client | null = null;
let memoryDb: SpmDatabase | null = null;
let initPromise: Promise<SpmDatabase> | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let pendingWriteCount = 0;
let currentRevision = 1;
let lastRemoteSyncCheckAt = 0;
let lastFullVerifyAt = 0;
let activeSyncPromise: Promise<boolean> | null = null;
const lastSavedHashes = new Map<string, string>();
const dbUpdateListeners = new Set<DbUpdateListener>();

export function subscribeDbUpdates(listener: DbUpdateListener): () => void {
  dbUpdateListeners.add(listener);
  return () => {
    dbUpdateListeners.delete(listener);
  };
}

export function getDbRevision(): number {
  return currentRevision;
}

function emitDbUpdate(revision: number, scopes: string[], at: string): void {
  const payload: DbUpdateEvent = {
    type: 'db:updated',
    revision,
    scopes,
    at,
  };
  for (const listener of dbUpdateListeners) {
    try {
      listener(payload);
    } catch {
      // ignore individual listener errors
    }
  }
}

export function isRemoteTursoConfigured(): boolean {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  return Boolean(url && !url.startsWith('MY_') && !url.includes('YOUR_'));
}

function getClient(): Client {
  if (clientInstance) return clientInstance;

  if (isRemoteTursoConfigured()) {
    const url = process.env.TURSO_DATABASE_URL!.trim();
    const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
    clientInstance = createClient(authToken ? { url, authToken } : { url });
  } else {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    clientInstance = createClient({ url: `file:${LOCAL_LIBSQL_FILE}` });
  }

  return clientInstance;
}

function hashSerialized(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!password || !stored) return false;
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    if (!salt || !hexHash) return false;
    try {
      const expected = Buffer.from(hexHash, 'hex');
      const actual = crypto.scryptSync(password, salt, 64);
      if (expected.length !== actual.length) return false;
      return crypto.timingSafeEqual(expected, actual);
    } catch {
      return false;
    }
  }
  const expectedDigest = crypto.createHash('sha256').update(stored).digest();
  const actualDigest = crypto.createHash('sha256').update(password).digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

function migrateUserPasswords(db: SpmDatabase): boolean {
  let changed = false;
  for (const u of db.users) {
    if (u.password && !u.password.startsWith('scrypt$')) {
      u.password = hashPassword(u.password);
      changed = true;
    }
    if (typeof u.tokenVersion !== 'number' || !Number.isFinite(u.tokenVersion) || u.tokenVersion < 1) {
      u.tokenVersion = 1;
      changed = true;
    }
  }
  return changed;
}

function normalizeDatabase(db: SpmDatabase): boolean {
  let dirty = false;

  if (!Array.isArray(db.users)) {
    db.users = [];
    dirty = true;
  }

  const hasSuperAdmin = db.users.some(
    (u) => u.username?.toLowerCase() === 'administrator'
  );
  if (!hasSuperAdmin) {
    const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();
    db.users.unshift({
      id: 'usr-superadmin',
      memberId: 'SPM-ADM-0000',
      nik: '00000001',
      username: 'Administrator',
      name: 'Administrator',
      email: 'administrator@spmfarmasi.or.id',
      password: envAdminPasscode ? hashPassword(envAdminPasscode) : '',
      tokenVersion: 1,
      role: 'admin',
      departmentId: 'dept-24',
      positionTitle: 'Administrator Utama Sistem (Full Access)',
      shift: 'Non-Shift (Office)',
      phone: '0811-9001-0000',
      joinDate: '2018-01-01',
      status: 'aktif',
    });
    dirty = true;
  }

  if (migrateUserPasswords(db)) {
    dirty = true;
  }

  // Ensure every member record has a unique username so login strictly matches Manajemen Anggota
  const takenUsernames = new Set<string>();
  for (const u of db.users) {
    if (u.username && u.username.trim()) {
      const normalized = u.username.trim();
      if (!takenUsernames.has(normalized.toLowerCase())) {
        if (normalized !== u.username) {
          u.username = normalized;
          dirty = true;
        }
        takenUsernames.add(normalized.toLowerCase());
        continue;
      }
    }
    const baseSource = (u.name || u.email?.split('@')[0] || u.memberId || 'anggota')
      .toLowerCase()
      .replace(/^apt\.?\s+/i, '')
      .replace(/[^a-z0-9\s._-]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const baseSlug = (baseSource.slice(0, 2).join('.') || 'anggota')
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 24) || 'anggota';
    const safeBase = baseSlug === 'administrator' ? 'anggota.spm' : baseSlug;
    let candidate = safeBase;
    let suffix = 2;
    while (candidate === 'administrator' || takenUsernames.has(candidate.toLowerCase())) {
      candidate = `${safeBase}${suffix}`;
      suffix += 1;
    }
    u.username = candidate;
    takenUsernames.add(candidate.toLowerCase());
    dirty = true;
  }

  if (!db.settings) {
    db.settings = createSeedDatabase().settings;
    dirty = true;
  }

  if (!Array.isArray(db.settings.guestAllowedPages)) {
    db.settings.guestAllowedPages = ['beranda', 'tentang', 'berita', 'kontak'];
    dirty = true;
  }

  if (
    typeof db.settings.monthlyMemberGrowthTarget !== 'number' ||
    db.settings.monthlyMemberGrowthTarget <= 0
  ) {
    db.settings.monthlyMemberGrowthTarget = 20;
    dirty = true;
  }

  if (typeof db.settings.logoUrl !== 'string' || !db.settings.logoUrl.trim()) {
    db.settings.logoUrl = '/assets/aistudio/srm_b437dc58.jpg';
    dirty = true;
  }

  if (!Array.isArray(db.loginLogs)) {
    db.loginLogs = [];
    dirty = true;
  }

  if (!Array.isArray(db.mediaAssets)) {
    const seeded = createSeedDatabase();
    const byUrl = new Map<string, MediaAsset>();
    for (const asset of seeded.mediaAssets) {
      byUrl.set(asset.url, asset);
    }
    let seq = 1;
    for (const n of db.news || []) {
      if (n.imageUrl && !byUrl.has(n.imageUrl)) {
        byUrl.set(n.imageUrl, {
          id: `med-mig-${seq++}`,
          name: `${n.title.slice(0, 40).replace(/[^a-zA-Z0-9_-]+/g, '-')}.jpg`,
          kind: 'photo',
          fileType: 'Foto Berita',
          fileSize: '-',
          url: n.imageUrl,
          caption: n.imageCaption,
          uploadedAt: n.publishedAt || todayIso(),
          uploadedBy: n.author || 'Admin',
        });
      }
      for (const gUrl of n.galleryUrls || []) {
        if (gUrl && !byUrl.has(gUrl)) {
          byUrl.set(gUrl, {
            id: `med-mig-${seq++}`,
            name: `Galeri-${n.id}-${seq}.jpg`,
            kind: 'photo',
            fileType: 'Foto Galeri',
            fileSize: '-',
            url: gUrl,
            uploadedAt: n.publishedAt || todayIso(),
            uploadedBy: n.author || 'Admin',
          });
        }
      }
      for (const att of n.attachments || []) {
        if (att.url && !byUrl.has(att.url)) {
          byUrl.set(att.url, {
            id: `med-mig-${seq++}`,
            name: att.name,
            kind:
              att.fileType.toLowerCase().includes('foto') || att.url.startsWith('data:image/')
                ? 'photo'
                : 'document',
            fileType: att.fileType,
            fileSize: att.fileSize,
            url: att.url,
            uploadedAt: att.uploadedAt || todayIso(),
            uploadedBy: n.author || 'Admin',
          });
        }
      }
    }
    db.mediaAssets = Array.from(byUrl.values());
    dirty = true;
  }

  if (!Array.isArray(db.officers)) {
    db.officers = [];
    dirty = true;
  } else {
    const isVisibleMember = (u: UserAccount): boolean =>
      u.id !== 'usr-superadmin' &&
      u.username?.toLowerCase() !== 'administrator' &&
      u.memberId?.toUpperCase() !== 'SPM-ADM-0000' &&
      u.email?.toLowerCase() !== 'administrator@spmfarmasi.or.id';

    const usedMemberNums = new Set<number>();
    const usedNiks = new Set<string>();
    const usedEmails = new Set<string>();
    for (const u of db.users) {
      const m = /^SPM-FRM-(\d+)$/i.exec(u.memberId || '');
      if (m) usedMemberNums.add(Number(m[1]));
      if (u.nik) usedNiks.add(u.nik.toLowerCase());
      if (u.email) usedEmails.add(u.email.toLowerCase());
    }
    let nextSeq = 601;
    while (usedMemberNums.has(nextSeq)) nextSeq += 1;

    for (const off of db.officers) {
      const visibleUsers = db.users.filter(isVisibleMember);
      let linkedUser =
        (off.userId ? visibleUsers.find((u) => u.id === off.userId) : undefined) ||
        (off.memberId
          ? visibleUsers.find((u) => u.memberId.toLowerCase() === off.memberId!.toLowerCase())
          : undefined) ||
        (off.name
          ? visibleUsers.find((u) => u.name.trim().toLowerCase() === off.name.trim().toLowerCase())
          : undefined) ||
        (off.email
          ? visibleUsers.find((u) => u.email.trim().toLowerCase() === off.email.trim().toLowerCase())
          : undefined);

      if (!linkedUser) {
        while (usedMemberNums.has(nextSeq)) nextSeq += 1;
        const memberId = `SPM-FRM-${String(nextSeq).padStart(4, '0')}`;
        usedMemberNums.add(nextSeq);

        let nikSeed = 10090000 + nextSeq;
        while (usedNiks.has(String(nikSeed))) nikSeed += 1;
        const nik = String(nikSeed);
        usedNiks.add(nik);

        const baseWords = (off.name || 'pengurus')
          .toLowerCase()
          .replace(/^(h\.|hj\.|dr\.|drs\.|ir\.|apt\.)\s+/i, '')
          .replace(/[^a-z0-9\s._-]/g, ' ')
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        const slugBase =
          (baseWords.slice(0, 2).join('.') || 'pengurus').replace(/[^a-z0-9._-]/g, '').slice(0, 24) ||
          'pengurus';
        let username = slugBase === 'administrator' ? 'pengurus.spm' : slugBase;
        let uSuffix = 2;
        while (username === 'administrator' || takenUsernames.has(username.toLowerCase())) {
          username = `${slugBase}${uSuffix}`;
          uSuffix += 1;
        }
        takenUsernames.add(username.toLowerCase());

        let email = (off.email || '').trim();
        if (!email || usedEmails.has(email.toLowerCase())) {
          email = `${username}@spmfarmasi.or.id`;
          let eSuffix = 2;
          while (usedEmails.has(email.toLowerCase())) {
            email = `${username}${eSuffix}@spmfarmasi.or.id`;
            eSuffix += 1;
          }
        }
        usedEmails.add(email.toLowerCase());

        const fallbackDeptId =
          off.departmentId && Array.isArray(db.departments) && db.departments.some((d) => d.id === off.departmentId)
            ? off.departmentId
            : (Array.isArray(db.departments) && db.departments[0]?.id) || 'dept-1';

        linkedUser = {
          id: `usr-off-${off.id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
          memberId,
          nik,
          username,
          name: (off.name || username).trim(),
          email,
          password: hashPassword(crypto.randomBytes(16).toString('hex')),
          tokenVersion: 1,
          role: off.isCurrent ? 'pengurus' : 'anggota',
          departmentId: fallbackDeptId,
          positionTitle: off.position || 'Pengurus',
          shift: 'Non-Shift (Office)',
          phone: '-',
          joinDate: todayIso(),
          status: off.isCurrent ? 'aktif' : 'nonaktif',
          ...(off.photoUrl ? { avatarUrl: off.photoUrl } : {}),
        };
        db.users.push(linkedUser);
        dirty = true;
      }

      if (off.userId !== linkedUser.id) {
        off.userId = linkedUser.id;
        dirty = true;
      }
      if (off.memberId !== linkedUser.memberId) {
        off.memberId = linkedUser.memberId;
        dirty = true;
      }
      if (off.name !== linkedUser.name) {
        off.name = linkedUser.name;
        dirty = true;
      }
      if (!off.departmentId && linkedUser.departmentId) {
        off.departmentId = linkedUser.departmentId;
        dirty = true;
      }
      if (!off.photoUrl && linkedUser.avatarUrl) {
        off.photoUrl = linkedUser.avatarUrl;
        dirty = true;
      }
    }
  }

  if (!Array.isArray(db.departments)) {
    db.departments = [];
    dirty = true;
  } else {
    db.departments = db.departments.map((d) => {
      const safeCount =
        typeof d.baseMemberCount === 'number' && Number.isFinite(d.baseMemberCount) && d.baseMemberCount >= 0
          ? Math.round(d.baseMemberCount)
          : 0;
      const safePrograms = Array.isArray(d.workPrograms) ? d.workPrograms : [];
      if (safeCount !== d.baseMemberCount || !Array.isArray(d.workPrograms)) {
        dirty = true;
      }
      return {
        ...d,
        baseMemberCount: safeCount,
        workPrograms: safePrograms,
      };
    });
  }

  if (!Array.isArray(db.news)) {
    db.news = [];
    dirty = true;
  }

  if (!Array.isArray(db.events)) {
    db.events = [];
    dirty = true;
  } else {
    db.events = db.events.map((evt) => {
      const nextUserIds = Array.isArray(evt.registeredUserIds)
        ? evt.registeredUserIds.filter((id): id is string => typeof id === 'string')
        : [];
      const nextGuests = Array.isArray(evt.registeredGuests) ? evt.registeredGuests : [];
      const nextQuota =
        typeof evt.quota === 'number' && Number.isFinite(evt.quota) && evt.quota > 0
          ? Math.round(evt.quota)
          : 100;
      if (
        !Array.isArray(evt.registeredUserIds) ||
        !Array.isArray(evt.registeredGuests) ||
        nextQuota !== evt.quota
      ) {
        dirty = true;
      }
      return {
        ...evt,
        quota: nextQuota,
        registeredUserIds: nextUserIds,
        registeredGuests: nextGuests,
      };
    });
  }

  if (!Array.isArray(db.aspirations)) {
    db.aspirations = [];
    dirty = true;
  }

  if (!Array.isArray(db.complaints)) {
    db.complaints = [];
    dirty = true;
  }

  if (ensureAnnualBipartitCycle(db)) {
    dirty = true;
  }

  if (!Array.isArray(db.consultations)) {
    db.consultations = [];
    dirty = true;
  }

  if (!Array.isArray(db.forumThreads)) {
    db.forumThreads = [];
    dirty = true;
  }

  if (!Array.isArray(db.documents)) {
    db.documents = [];
    dirty = true;
  } else {
    const doc5Idx = db.documents.findIndex((d) => d.id === 'doc-5');
    if (doc5Idx === -1) {
      db.documents.push({
        id: 'doc-5',
        title: PKB_2026_TITLE,
        category: 'PKB',
        version: 'Edisi Resmi 2026–2028',
        documentNumber: PKB_2026_REGISTRATION_NUMBER,
        effectiveDate: PKB_2026_EFFECTIVE_DATE,
        issuer: 'PT. Nulab Pharmaceutical Indonesia & SPM PT. Nulab Pharmaceutical Indonesia',
        status: 'Berlaku',
        tags: ['PKB 2026–2028', 'PT. Nulab Pharmaceutical Indonesia', 'Kemnaker 260701024', '62 Pasal'],
        attachmentUrl: PKB_2026_PDF_URL,
        attachmentName: PKB_2026_PDF_NAME,
        updatedAt: PKB_2026_EFFECTIVE_DATE,
        fileSize: '4.9 MB',
        summary: PKB_2026_SUMMARY,
        contentPreview:
          'PASAL 62 MASA BERLAKU — Perjanjian Kerja Bersama ini berlaku untuk jangka waktu 2 (dua) tahun (18 Juli 2026 s.d. 17 Juli 2028), ditandatangani bersama di Jakarta pada 27 Mei 2026 dan terdaftar pada Kementerian Ketenagakerjaan RI Nomor KEP. 4/HI.00.01/00.0000.260701024/P-1/VII/2026.',
        memberOnly: true,
      });
      dirty = true;
    } else if (
      !db.documents[doc5Idx].attachmentUrl ||
      db.documents[doc5Idx].attachmentUrl !== PKB_2026_PDF_URL ||
      (!db.documents[doc5Idx].memberOnly &&
        (!db.documents[doc5Idx].updatedAt ||
          db.documents[doc5Idx].updatedAt <= PKB_2026_EFFECTIVE_DATE))
    ) {
      db.documents[doc5Idx] = {
        ...db.documents[doc5Idx],
        title: PKB_2026_TITLE,
        version: 'Edisi Resmi 2026–2028',
        documentNumber: PKB_2026_REGISTRATION_NUMBER,
        effectiveDate: PKB_2026_EFFECTIVE_DATE,
        issuer: 'PT. Nulab Pharmaceutical Indonesia & SPM PT. Nulab Pharmaceutical Indonesia',
        status: 'Berlaku',
        attachmentUrl: PKB_2026_PDF_URL,
        attachmentName: PKB_2026_PDF_NAME,
        fileSize: '4.9 MB',
        summary: PKB_2026_SUMMARY,
        memberOnly: true,
        updatedAt: PKB_2026_EFFECTIVE_DATE,
      };
      dirty = true;
    }

    const doc2Idx = db.documents.findIndex((d) => d.id === 'doc-2');
    if (doc2Idx === -1) {
      db.documents.push({
        id: 'doc-2',
        title: PKB_2024_TITLE,
        category: 'PKB',
        version: 'Edisi Resmi 2024–2026',
        documentNumber: PKB_2024_REGISTRATION_NUMBER,
        effectiveDate: PKB_2024_EFFECTIVE_DATE,
        issuer: 'PT. Nulab Pharmaceutical Indonesia & SPM PT. Nulab Pharmaceutical Indonesia',
        status: 'Arsip',
        tags: ['PKB 2024–2026', 'PT. Nulab Pharmaceutical Indonesia', 'Kemnaker 240703006', '62 Pasal'],
        attachmentUrl: PKB_2024_PDF_URL,
        attachmentName: PKB_2024_PDF_NAME,
        updatedAt: PKB_2024_EFFECTIVE_DATE,
        fileSize: '4.8 MB',
        summary: PKB_2024_SUMMARY,
        contentPreview:
          'PASAL 62 MASA BERLAKU — Perjanjian Kerja Bersama ini berlaku untuk jangka waktu 2 (dua) tahun (18 Juli 2024 s.d. 17 Juli 2026), ditandatangani bersama di Jakarta pada 27 Mei 2024 dan terdaftar pada Kementerian Ketenagakerjaan RI Nomor KEP. 4/HI.00.01/00.0000.240703006/B/VIII/2024.',
        memberOnly: true,
      });
      dirty = true;
    } else if (
      !db.documents[doc2Idx].attachmentUrl ||
      db.documents[doc2Idx].attachmentUrl !== PKB_2024_PDF_URL ||
      (!db.documents[doc2Idx].memberOnly &&
        (!db.documents[doc2Idx].updatedAt ||
          db.documents[doc2Idx].updatedAt <= '2024-09-01'))
    ) {
      db.documents[doc2Idx] = {
        ...db.documents[doc2Idx],
        title: PKB_2024_TITLE,
        version: 'Edisi Resmi 2024–2026',
        documentNumber: PKB_2024_REGISTRATION_NUMBER,
        effectiveDate: PKB_2024_EFFECTIVE_DATE,
        issuer: 'PT. Nulab Pharmaceutical Indonesia & SPM PT. Nulab Pharmaceutical Indonesia',
        status: 'Arsip',
        tags: ['PKB 2024–2026', 'PT. Nulab Pharmaceutical Indonesia', 'Kemnaker 240703006', '62 Pasal'],
        attachmentUrl: PKB_2024_PDF_URL,
        attachmentName: PKB_2024_PDF_NAME,
        fileSize: '4.8 MB',
        summary: PKB_2024_SUMMARY,
        contentPreview:
          'PASAL 62 MASA BERLAKU — Perjanjian Kerja Bersama ini berlaku untuk jangka waktu 2 (dua) tahun (18 Juli 2024 s.d. 17 Juli 2026), ditandatangani bersama di Jakarta pada 27 Mei 2024 dan terdaftar pada Kementerian Ketenagakerjaan RI Nomor KEP. 4/HI.00.01/00.0000.240703006/B/VIII/2024.',
        memberOnly: true,
        updatedAt: PKB_2024_EFFECTIVE_DATE,
      };
      dirty = true;
    }
  }

  if (!Array.isArray(db.pkbPeriods) || db.pkbPeriods.length === 0) {
    db.pkbPeriods = createInitialPkbPeriods();
    dirty = true;
  } else {
    const pkb2026 = db.pkbPeriods.find((p) => p.id === 'pkb-2026-2028');
    if (pkb2026) {
      if (
        !pkb2026.attachmentUrl ||
        pkb2026.attachmentUrl.startsWith('data:text/plain') ||
        pkb2026.attachmentUrl !== PKB_2026_PDF_URL
      ) {
        pkb2026.attachmentUrl = PKB_2026_PDF_URL;
        pkb2026.attachmentName = PKB_2026_PDF_NAME;
        pkb2026.memberOnlyDocument = true;
        pkb2026.linkedDocumentId = 'doc-5';
        dirty = true;
      }
      if (
        !pkb2026.memberOnlyDocument &&
        (!pkb2026.updatedAt || pkb2026.updatedAt <= PKB_2026_EFFECTIVE_DATE)
      ) {
        pkb2026.memberOnlyDocument = true;
        dirty = true;
      }
      if (
        !Array.isArray(pkb2026.pages) ||
        pkb2026.pages.length < PKB_2026_PAGES.length
      ) {
        pkb2026.pages = PKB_2026_PAGES;
        dirty = true;
      }
      if (pkb2026.registrationNumber === 'KEP.412/HIJ/PKB/DISNAKER/2026') {
        pkb2026.title = PKB_2026_TITLE;
        pkb2026.registrationNumber = PKB_2026_REGISTRATION_NUMBER;
        pkb2026.effectiveDate = PKB_2026_EFFECTIVE_DATE;
        pkb2026.summary = PKB_2026_SUMMARY;
        pkb2026.highlightChanges = PKB_2026_HIGHLIGHTS;
        pkb2026.clauses = PKB_2026_CLAUSES;
        pkb2026.memberOnlyDocument = true;
        pkb2026.updatedAt = PKB_2026_EFFECTIVE_DATE;
        dirty = true;
      }
    }

    const pkb2024 = db.pkbPeriods.find((p) => p.id === 'pkb-2024-2026');
    if (pkb2024) {
      if (
        !pkb2024.attachmentUrl ||
        pkb2024.attachmentUrl.startsWith('data:text/plain') ||
        pkb2024.attachmentUrl !== PKB_2024_PDF_URL
      ) {
        pkb2024.attachmentUrl = PKB_2024_PDF_URL;
        pkb2024.attachmentName = PKB_2024_PDF_NAME;
        pkb2024.memberOnlyDocument = true;
        pkb2024.linkedDocumentId = 'doc-2';
        dirty = true;
      }
      if (
        !pkb2024.memberOnlyDocument &&
        (!pkb2024.updatedAt || pkb2024.updatedAt <= '2024-09-01')
      ) {
        pkb2024.memberOnlyDocument = true;
        dirty = true;
      }
      if (
        !Array.isArray(pkb2024.pages) ||
        pkb2024.pages.length < PKB_2024_PAGES.length
      ) {
        pkb2024.pages = PKB_2024_PAGES;
        dirty = true;
      }
      if (
        pkb2024.registrationNumber === 'KEP.188/HIJ/PKB/DISNAKER/2024' ||
        pkb2024.title === 'Perjanjian Kerja Bersama (PKB) Periode 2024–2026'
      ) {
        pkb2024.title = PKB_2024_TITLE;
        pkb2024.registrationNumber = PKB_2024_REGISTRATION_NUMBER;
        pkb2024.effectiveDate = PKB_2024_EFFECTIVE_DATE;
        pkb2024.summary = PKB_2024_SUMMARY;
        pkb2024.highlightChanges = PKB_2024_HIGHLIGHTS;
        pkb2024.clauses = PKB_2024_CLAUSES;
        pkb2024.memberOnlyDocument = true;
        pkb2024.updatedAt = PKB_2024_EFFECTIVE_DATE;
        dirty = true;
      }
    }
  }

  if (!Array.isArray(db.dues)) {
    db.dues = [];
    dirty = true;
  }

  if (!Array.isArray(db.financeEntries)) {
    db.financeEntries = [];
    dirty = true;
  }

  if (!Array.isArray(db.notifications)) {
    db.notifications = [];
    dirty = true;
  }

  if (!Array.isArray(db.contactMessages)) {
    db.contactMessages = [];
    dirty = true;
  }

  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = [];
    dirty = true;
  }

  if (!Array.isArray(db.announcements)) {
    db.announcements = [];
    dirty = true;
  }

  if (!Array.isArray(db.polls)) {
    db.polls = [];
    dirty = true;
  } else {
    db.polls = db.polls.map((poll) => {
      const nextOptions = Array.isArray(poll.options)
        ? poll.options.map((opt, idx) => ({
            id: typeof opt.id === 'string' && opt.id ? opt.id : `opt-${poll.id}-${idx}`,
            label: typeof opt.label === 'string' ? opt.label : `Opsi ${idx + 1}`,
            votes:
              typeof opt.votes === 'number' && Number.isFinite(opt.votes) && opt.votes >= 0
                ? Math.round(opt.votes)
                : 0,
          }))
        : [];
      const nextVoted = Array.isArray(poll.votedUserIds)
        ? Array.from(new Set(poll.votedUserIds.filter((id): id is string => typeof id === 'string')))
        : [];
      if (!Array.isArray(poll.options) || !Array.isArray(poll.votedUserIds)) {
        dirty = true;
      }
      return {
        ...poll,
        category: poll.category || 'Umum',
        targetDepartmentId: poll.targetDepartmentId || 'all',
        quorumTarget:
          typeof poll.quorumTarget === 'number' && Number.isFinite(poll.quorumTarget) && poll.quorumTarget >= 0
            ? Math.round(poll.quorumTarget)
            : 0,
        anonymous: poll.anonymous !== false,
        allowChangeVote: Boolean(poll.allowChangeVote),
        options: nextOptions,
        votedUserIds: nextVoted,
      };
    });
  }

  return dirty;
}

async function ensureSchema(client: Client): Promise<void> {
  const statements: InStatement[] = [
    `CREATE TABLE IF NOT EXISTS ${SETTINGS_TABLE} (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ${SYNC_STATE_TABLE} (
      id TEXT PRIMARY KEY,
      revision INTEGER NOT NULL,
      scopes TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  ];

  for (const { table } of COLLECTION_TABLES) {
    statements.push(
      `CREATE TABLE IF NOT EXISTS ${table} (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL,
        data TEXT NOT NULL
      )`
    );
    statements.push(
      `CREATE INDEX IF NOT EXISTS idx_${table}_sort_order ON ${table} (sort_order)`
    );
  }

  await client.batch(statements, 'write');
}

async function loadFromTurso(client: Client): Promise<SpmDatabase | null> {
  const settingsRes = await client.execute({
    sql: `SELECT data FROM ${SETTINGS_TABLE} WHERE id = ? LIMIT 1`,
    args: ['default'],
  });

  if (settingsRes.rows.length === 0) {
    return null;
  }

  const readQueries: InStatement[] = COLLECTION_TABLES.map(({ table }) => ({
    sql: `SELECT data FROM ${table} ORDER BY sort_order ASC`,
    args: [],
  }));

  const results = await client.batch(readQueries, 'read');
  const parsed: Partial<SpmDatabase> = {
    settings: JSON.parse(String(settingsRes.rows[0].data)) as SpmDatabase['settings'],
  };

  COLLECTION_TABLES.forEach(({ key }, idx) => {
    const rows = results[idx]?.rows ?? [];
    (parsed as Record<string, unknown>)[key] = rows.map((row) => JSON.parse(String(row.data)));
  });

  return parsed as SpmDatabase;
}

function buildPersistStatements(
  db: SpmDatabase,
  forceAll: boolean
): { statements: InStatement[]; pendingHashes: Map<string, string> } {
  const statements: InStatement[] = [];
  const pendingHashes = new Map<string, string>();

  const settingsJson = JSON.stringify(db.settings);
  const settingsHash = hashSerialized(settingsJson);
  if (forceAll || lastSavedHashes.get('settings') !== settingsHash) {
    statements.push({
      sql: `INSERT INTO ${SETTINGS_TABLE} (id, data, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      args: ['default', settingsJson, formatNow()],
    });
    pendingHashes.set('settings', settingsHash);
  }

  for (const { key, table } of COLLECTION_TABLES) {
    const items = Array.isArray(db[key]) ? db[key] : [];
    const serializedCollection = JSON.stringify(items);
    const colHash = hashSerialized(serializedCollection);

    if (!forceAll && lastSavedHashes.get(key) === colHash) {
      continue;
    }

    statements.push({
      sql: `DELETE FROM ${table}`,
      args: [],
    });

    items.forEach((item, index) => {
      const recordId =
        item && typeof item === 'object' && 'id' in item && typeof item.id === 'string' && item.id
          ? item.id
          : `${key}-${index}`;
      statements.push({
        sql: `INSERT INTO ${table} (id, sort_order, data) VALUES (?, ?, ?)`,
        args: [recordId, index, JSON.stringify(item)],
      });
    });

    pendingHashes.set(key, colHash);
  }

  return { statements, pendingHashes };
}

async function readSyncState(client: Client): Promise<{ revision: number; scopes: string[]; updatedAt: string } | null> {
  const res = await client.execute({
    sql: `SELECT revision, scopes, updated_at FROM ${SYNC_STATE_TABLE} WHERE id = ? LIMIT 1`,
    args: [SYNC_STATE_ID],
  });
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  let parsedScopes: string[] = [];
  try {
    const raw = JSON.parse(String(row.scopes || '[]'));
    if (Array.isArray(raw)) {
      parsedScopes = raw.filter((s): s is string => typeof s === 'string');
    }
  } catch {
    parsedScopes = [];
  }
  return {
    revision: Number(row.revision) || 1,
    scopes: parsedScopes,
    updatedAt: String(row.updated_at || formatNow()),
  };
}

async function flushToTurso(
  client: Client,
  db: SpmDatabase,
  forceAll = false,
  emitEvent = true
): Promise<string[]> {
  const { statements, pendingHashes } = buildPersistStatements(db, forceAll);
  if (statements.length === 0) return [];

  const changedScopes = Array.from(pendingHashes.keys());
  const nowStr = formatNow();
  statements.push({
    sql: `INSERT INTO ${SYNC_STATE_TABLE} (id, revision, scopes, updated_at)
          VALUES (?, 1, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            revision = ${SYNC_STATE_TABLE}.revision + 1,
            scopes = excluded.scopes,
            updated_at = excluded.updated_at`,
    args: [SYNC_STATE_ID, JSON.stringify(changedScopes), nowStr],
  });

  await client.batch(statements, 'write');
  for (const [k, v] of pendingHashes.entries()) {
    lastSavedHashes.set(k, v);
  }

  const syncState = await readSyncState(client).catch(() => null);
  currentRevision = syncState ? syncState.revision : currentRevision + 1;
  lastRemoteSyncCheckAt = Date.now();
  lastFullVerifyAt = Date.now();

  if (emitEvent) {
    emitDbUpdate(currentRevision, changedScopes, syncState?.updatedAt || nowStr);
  }
  return changedScopes;
}

function collectChangedScopes(db: SpmDatabase): string[] {
  const changed: string[] = [];
  if (lastSavedHashes.get('settings') !== hashSerialized(JSON.stringify(db.settings))) {
    changed.push('settings');
  }
  for (const { key } of COLLECTION_TABLES) {
    const items = Array.isArray(db[key]) ? db[key] : [];
    if (lastSavedHashes.get(key) !== hashSerialized(JSON.stringify(items))) {
      changed.push(key);
    }
  }
  return changed;
}

function snapshotCollectionHashes(db: SpmDatabase): void {
  lastSavedHashes.set('settings', hashSerialized(JSON.stringify(db.settings)));
  for (const { key } of COLLECTION_TABLES) {
    const items = Array.isArray(db[key]) ? db[key] : [];
    lastSavedHashes.set(key, hashSerialized(JSON.stringify(items)));
  }
}

export async function initDb(): Promise<SpmDatabase> {
  if (memoryDb) return memoryDb;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const client = getClient();
    await ensureSchema(client);

    const existing = await loadFromTurso(client);
    if (existing) {
      const dirty = normalizeDatabase(existing);
      snapshotCollectionHashes(existing);
      const syncState = await readSyncState(client).catch(() => null);
      if (syncState) {
        currentRevision = syncState.revision;
      } else {
        await client.execute({
          sql: `INSERT OR IGNORE INTO ${SYNC_STATE_TABLE} (id, revision, scopes, updated_at) VALUES (?, ?, ?, ?)`,
          args: [SYNC_STATE_ID, 1, '[]', formatNow()],
        });
        currentRevision = 1;
      }
      if (dirty) {
        await flushToTurso(client, existing, true, false);
      }
      lastRemoteSyncCheckAt = Date.now();
      lastFullVerifyAt = Date.now();
      memoryDb = existing;
      return existing;
    }

    let initialDb: SpmDatabase | null = null;
    if (isRemoteTursoConfigured() && fs.existsSync(LOCAL_LIBSQL_FILE)) {
      const localClient = createClient({ url: `file:${LOCAL_LIBSQL_FILE}` });
      try {
        initialDb = await loadFromTurso(localClient);
      } catch {
        initialDb = null;
      } finally {
        localClient.close();
      }
    }

    if (!initialDb && fs.existsSync(LEGACY_JSON_FILE)) {
      try {
        const raw = fs.readFileSync(LEGACY_JSON_FILE, 'utf-8');
        initialDb = JSON.parse(raw) as SpmDatabase;
      } catch {
        initialDb = null;
      }
    }

    if (!initialDb) {
      initialDb = createSeedDatabase();
    }

    normalizeDatabase(initialDb);
    await flushToTurso(client, initialDb, true, false);
    memoryDb = initialDb;
    return initialDb;
  })();

  try {
    return await initPromise;
  } finally {
    initPromise = null;
  }
}

export function getDb(): SpmDatabase {
  if (!memoryDb) {
    throw new Error('Database belum diinisialisasi. Panggil initDb() sebelum mengakses getDb().');
  }
  return memoryDb;
}

export function saveDb(db: SpmDatabase): Promise<void> {
  memoryDb = db;
  pendingWriteCount += 1;
  const runWrite = writeQueue
    .then(async () => {
      const client = getClient();
      await flushToTurso(client, db, false, true);
    })
    .finally(() => {
      pendingWriteCount = Math.max(0, pendingWriteCount - 1);
    });
  writeQueue = runWrite.catch(() => undefined);
  return runWrite;
}

export async function syncFromTursoIfNeeded(
  forceRevisionCheck = false,
  forceFullReload = false
): Promise<boolean> {
  if (!memoryDb || pendingWriteCount > 0) return false;
  if (activeSyncPromise) return activeSyncPromise;

  const now = Date.now();
  if (!forceRevisionCheck && !forceFullReload && now - lastRemoteSyncCheckAt < 1500) {
    return false;
  }

  activeSyncPromise = (async () => {
    try {
      if (pendingWriteCount > 0) return false;
      const client = getClient();
      lastRemoteSyncCheckAt = Date.now();

      const syncState = await readSyncState(client);
      const revisionChanged = Boolean(syncState && syncState.revision > currentRevision);
      const needsFullVerify = forceFullReload || Date.now() - lastFullVerifyAt >= 12000;

      if (!revisionChanged && !needsFullVerify) {
        return false;
      }

      lastFullVerifyAt = Date.now();
      const remoteDb = await loadFromTurso(client);
      if (!remoteDb || pendingWriteCount > 0) {
        return false;
      }

      normalizeDatabase(remoteDb);
      const changedScopes = collectChangedScopes(remoteDb);
      if (!revisionChanged && changedScopes.length === 0) {
        return false;
      }

      memoryDb = remoteDb;
      snapshotCollectionHashes(remoteDb);
      const effectiveScopes =
        changedScopes.length > 0 ? changedScopes : syncState?.scopes || [];
      currentRevision = syncState && syncState.revision > currentRevision
        ? syncState.revision
        : currentRevision + 1;

      if (effectiveScopes.length > 0 || revisionChanged) {
        emitDbUpdate(currentRevision, effectiveScopes, syncState?.updatedAt || formatNow());
      }
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

export async function pingDb(): Promise<{ ok: boolean; mode: 'turso' | 'local-libsql' }> {
  const client = getClient();
  await client.execute({ sql: 'SELECT 1 AS ok', args: [] });
  return {
    ok: true,
    mode: isRemoteTursoConfigured() ? 'turso' : 'local-libsql',
  };
}

export function hasActiveAdminCredential(db: SpmDatabase): boolean {
  if (process.env.ADMIN_PASSCODE?.trim()) return true;
  return db.users.some(
    (u) =>
      u.role === 'admin' &&
      u.status === 'aktif' &&
      typeof u.password === 'string' &&
      u.password.startsWith('scrypt$')
  );
}

export function stripPassword(user: UserAccount): PublicUser {
  const { password: _pw, tokenVersion: _tv, ...rest } = user;
  return rest;
}

function getJakartaDateParts(d: Date = new Date()): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of formatter.formatToParts(d)) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return {
    year: map.year || String(d.getUTCFullYear()),
    month: map.month || '01',
    day: map.day || '01',
    hour: map.hour === '24' ? '00' : map.hour || '00',
    minute: map.minute || '00',
    second: map.second || '00',
  };
}

export function formatNow(): string {
  const p = getJakartaDateParts();
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

export function todayIso(): string {
  const p = getJakartaDateParts();
  return `${p.year}-${p.month}-${p.day}`;
}

export function appendAuditLog(
  db: SpmDatabase,
  actorName: string,
  actorRole: string,
  action: string,
  target: string
): void {
  db.auditLogs.unshift({
    id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: formatNow(),
    actorName,
    actorRole,
    action,
    target,
  });
  if (db.auditLogs.length > 200) {
    db.auditLogs = db.auditLogs.slice(0, 200);
  }
}

export function appendLoginLog(
  db: SpmDatabase,
  entry: Omit<LoginLog, 'id' | 'timestamp'>
): void {
  if (!Array.isArray(db.loginLogs)) {
    db.loginLogs = [];
  }
  db.loginLogs.unshift({
    id: `llog-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: formatNow(),
    ...entry,
  });
  if (db.loginLogs.length > 500) {
    db.loginLogs = db.loginLogs.slice(0, 500);
  }
}
