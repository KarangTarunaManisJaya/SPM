import type {
  BipartitHistoryCase,
  BipartitYearHistory,
  Complaint,
  SpmDatabase,
} from '../src/types/spm.js';

const JAKARTA_TZ = 'Asia/Jakarta';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const COMPLAINT_CATEGORIES: Complaint['category'][] = [
  'Upah & Lembur',
  'Keselamatan Kerja (K3)',
  'Status Kerja & Mutasi',
  'Disiplin & SP',
  'Lainnya',
];

export function getJakartaNowParts(date: Date = new Date()): {
  year: number;
  month: number;
  isoDate: string;
  isoDateTime: string;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const y = map.year || String(date.getUTCFullYear());
  const m = map.month || '01';
  const d = map.day || '01';
  const hh = map.hour === '24' ? '00' : map.hour || '00';
  const mm = map.minute || '00';
  const ss = map.second || '00';
  return {
    year: Number(y) || date.getUTCFullYear(),
    month: Number(m) || 1,
    isoDate: `${y}-${m}-${d}`,
    isoDateTime: `${y}-${m}-${d} ${hh}:${mm}:${ss}`,
  };
}

export function getCurrentJakartaYear(date: Date = new Date()): number {
  return getJakartaNowParts(date).year;
}

export function todayJakartaIso(date: Date = new Date()): string {
  return getJakartaNowParts(date).isoDate;
}

function parseComplaintYear(createdAt?: string, fallbackYear?: number): number {
  const match = /^(\d{4})/.exec((createdAt || '').trim());
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 2000 && parsed <= 2100) {
      return parsed;
    }
  }
  return fallbackYear ?? getCurrentJakartaYear();
}

function parseComplaintMonth(createdAt?: string): number {
  const match = /^\d{4}-(\d{2})/.exec((createdAt || '').trim());
  if (match) {
    const m = Number(match[1]);
    if (Number.isFinite(m) && m >= 1 && m <= 12) return m;
  }
  return 1;
}

export function buildBipartitYearSnapshot(
  year: number,
  complaints: Complaint[],
  reason: BipartitYearHistory['resetReason'] = 'Pergantian Tahun Otomatis',
  archivedAt: string = getJakartaNowParts().isoDateTime
): BipartitYearHistory {
  const byStatus: BipartitYearHistory['byStatus'] = {
    Diajukan: 0,
    Verifikasi: 0,
    'Mediasi Bipartit': 0,
    Selesai: 0,
  };
  const byUrgency: BipartitYearHistory['byUrgency'] = {
    Mendesak: 0,
    Tinggi: 0,
    Normal: 0,
  };
  const catMap = new Map<Complaint['category'], { total: number; resolved: number }>();
  for (const cat of COMPLAINT_CATEGORIES) {
    catMap.set(cat, { total: 0, resolved: 0 });
  }
  const deptMap = new Map<string, { departmentId: string; departmentName: string; total: number; resolved: number }>();
  const monthBuckets = MONTH_LABELS.map((label, idx) => ({
    month: idx + 1,
    label,
    total: 0,
    resolved: 0,
  }));

  const cases: BipartitHistoryCase[] = [];

  for (const cmp of complaints) {
    if (byStatus[cmp.status] !== undefined) byStatus[cmp.status] += 1;
    if (byUrgency[cmp.urgency] !== undefined) byUrgency[cmp.urgency] += 1;

    const catEntry = catMap.get(cmp.category) || { total: 0, resolved: 0 };
    catEntry.total += 1;
    if (cmp.status === 'Selesai') catEntry.resolved += 1;
    catMap.set(cmp.category, catEntry);

    const deptKey = cmp.departmentId || cmp.departmentName || 'umum';
    const existingDept = deptMap.get(deptKey) || {
      departmentId: cmp.departmentId || '',
      departmentName: cmp.departmentName || 'Umum',
      total: 0,
      resolved: 0,
    };
    existingDept.total += 1;
    if (cmp.status === 'Selesai') existingDept.resolved += 1;
    deptMap.set(deptKey, existingDept);

    const monthNum = parseComplaintMonth(cmp.createdAt);
    const bucket = monthBuckets[monthNum - 1];
    if (bucket) {
      bucket.total += 1;
      if (cmp.status === 'Selesai') bucket.resolved += 1;
    }

    cases.push({
      id: cmp.id,
      ticketNumber: cmp.ticketNumber,
      createdAt: cmp.createdAt,
      ...(cmp.resolvedAt ? { resolvedAt: cmp.resolvedAt } : {}),
      departmentId: cmp.departmentId,
      departmentName: cmp.departmentName,
      category: cmp.category,
      urgency: cmp.urgency,
      subject: cmp.subject,
      status: cmp.status,
      ...(cmp.assignedOfficer ? { assignedOfficer: cmp.assignedOfficer } : {}),
      ...(cmp.resolutionNotes ? { resolutionNotes: cmp.resolutionNotes } : {}),
      ...(cmp.authorName ? { authorName: cmp.authorName } : {}),
    });
  }

  cases.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || b.ticketNumber.localeCompare(a.ticketNumber));

  const totalCases = complaints.length;
  const resolvedCases = byStatus.Selesai;
  const mediasiCases = byStatus['Mediasi Bipartit'];
  const openCases = totalCases - resolvedCases;
  const resolutionRatePct = totalCases > 0 ? Number(((resolvedCases / totalCases) * 100).toFixed(1)) : 0;

  return {
    year,
    periodLabel: `Tahun ${year}`,
    totalCases,
    resolvedCases,
    mediasiCases,
    openCases,
    resolutionRatePct,
    byStatus,
    byCategory: COMPLAINT_CATEGORIES.map((category) => ({
      category,
      total: catMap.get(category)?.total || 0,
      resolved: catMap.get(category)?.resolved || 0,
    })),
    byUrgency,
    byDepartment: Array.from(deptMap.values()).sort(
      (a, b) => b.total - a.total || a.departmentName.localeCompare(b.departmentName, 'id')
    ),
    byMonth: monthBuckets,
    cases,
    archivedAt,
    resetReason: reason,
  };
}

function mergeHistoryYearRecord(
  history: BipartitYearHistory[],
  snapshot: BipartitYearHistory
): BipartitYearHistory[] {
  const existingIdx = history.findIndex((h) => h.year === snapshot.year);
  if (existingIdx === -1) {
    return [snapshot, ...history].sort((a, b) => b.year - a.year);
  }
  const existing = history[existingIdx];
  if (snapshot.totalCases === 0 && existing.totalCases > 0) {
    return history;
  }
  // Merge existing + new snapshot cases without duplicates
  const seenIds = new Set<string>();
  const combinedCases: BipartitHistoryCase[] = [];
  for (const c of [...existing.cases, ...snapshot.cases]) {
    const key = c.id || c.ticketNumber;
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    combinedCases.push(c);
  }
  const fakeComplaints: Complaint[] = combinedCases.map((c) => ({
    id: c.id,
    ticketNumber: c.ticketNumber,
    userId: '',
    authorName: c.authorName || '',
    departmentId: c.departmentId,
    departmentName: c.departmentName,
    category: c.category,
    urgency: c.urgency,
    subject: c.subject,
    chronology: '',
    createdAt: c.createdAt,
    resolvedAt: c.resolvedAt,
    status: c.status,
    assignedOfficer: c.assignedOfficer,
    resolutionNotes: c.resolutionNotes,
  }));
  const merged = buildBipartitYearSnapshot(
    snapshot.year,
    fakeComplaints,
    snapshot.resetReason,
    snapshot.archivedAt
  );
  const next = [...history];
  next[existingIdx] = merged;
  return next.sort((a, b) => b.year - a.year);
}

/**
 * Ensures:
 * 1) One-time clean reset of pre-existing seed bipartit data so initial count starts at 0.
 * 2) Automatic yearly rollover every Jan 1 (Asia/Jakarta): archives all prior-year
 *    bipartit data into detailed settings.bipartitYearlyHistory and resets active
 *    complaints back to 0 for the new year.
 */
export function ensureAnnualBipartitCycle(
  db: SpmDatabase,
  nowDate: Date = new Date()
): boolean {
  const nowParts = getJakartaNowParts(nowDate);
  const currentYear = nowParts.year;
  let dirty = false;

  if (!Array.isArray(db.complaints)) {
    db.complaints = [];
    dirty = true;
  }

  if (!Array.isArray(db.settings.bipartitYearlyHistory)) {
    db.settings.bipartitYearlyHistory = [];
    dirty = true;
  }

  // One-time reset of legacy seed/pre-reset bipartit data
  if (!db.settings.bipartitResetInitialized) {
    if (db.complaints.length > 0) {
      db.complaints = [];
    }
    db.settings.bipartitYearlyHistory = [];
    db.settings.bipartitActiveYear = currentYear;
    db.settings.bipartitLastResetAt = nowParts.isoDate;
    db.settings.bipartitResetInitialized = true;
    return true;
  }

  if (
    typeof db.settings.bipartitActiveYear !== 'number' ||
    !Number.isFinite(db.settings.bipartitActiveYear)
  ) {
    db.settings.bipartitActiveYear = currentYear;
    dirty = true;
  }

  const activeYear = db.settings.bipartitActiveYear;

  if (currentYear > activeYear) {
    const priorComplaints: Complaint[] = [];
    const currentYearComplaints: Complaint[] = [];

    for (const cmp of db.complaints) {
      const cmpYear = parseComplaintYear(cmp.createdAt, activeYear);
      if (cmpYear < currentYear) {
        priorComplaints.push(cmp);
      } else {
        currentYearComplaints.push(cmp);
      }
    }

    // Group prior complaints by year, always ensuring activeYear is recorded even if 0 cases
    const yearsMap = new Map<number, Complaint[]>();
    for (let y = activeYear; y < currentYear; y++) {
      yearsMap.set(y, []);
    }
    for (const cmp of priorComplaints) {
      const y = parseComplaintYear(cmp.createdAt, activeYear);
      const list = yearsMap.get(y) || [];
      list.push(cmp);
      yearsMap.set(y, list);
    }

    let updatedHistory = [...(db.settings.bipartitYearlyHistory || [])];
    for (const [yr, list] of Array.from(yearsMap.entries()).sort((a, b) => a[0] - b[0])) {
      const snapshot = buildBipartitYearSnapshot(
        yr,
        list,
        'Pergantian Tahun Otomatis',
        nowParts.isoDateTime
      );
      updatedHistory = mergeHistoryYearRecord(updatedHistory, snapshot);
    }

    db.settings.bipartitYearlyHistory = updatedHistory;
    db.complaints = currentYearComplaints;
    db.settings.bipartitActiveYear = currentYear;
    db.settings.bipartitLastResetAt = nowParts.isoDate;

    if (!Array.isArray(db.auditLogs)) {
      db.auditLogs = [];
    }
    db.auditLogs.unshift({
      id: `aud-bipartit-reset-${currentYear}-${Date.now()}`,
      timestamp: nowParts.isoDateTime.slice(0, 16),
      actorName: 'Sistem Otomatis SPM',
      actorRole: 'system',
      action: 'Reset Tahunan Bipartit Otomatis',
      target: `Arsip Tahun ${activeYear} (${priorComplaints.length} kasus) → Tahun ${currentYear} direset ke 0`,
    });

    return true;
  }

  return dirty;
}
