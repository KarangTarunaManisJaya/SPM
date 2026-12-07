import type {
  BipartitHistoryCase,
  BipartitYearHistory,
  Complaint,
  SystemSettings,
} from '../types/spm';
import { currentJakartaYear } from './jakartaTime';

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

export interface BipartitYearTimelineEntry extends BipartitYearHistory {
  isCurrentActiveYear: boolean;
}

function parseMonth(createdAt?: string): number {
  const match = /^\d{4}-(\d{2})/.exec((createdAt || '').trim());
  if (match) {
    const m = Number(match[1]);
    if (Number.isFinite(m) && m >= 1 && m <= 12) return m;
  }
  return 1;
}

export function buildActiveYearBipartitSnapshot(
  activeYear: number,
  complaints: Complaint[]
): BipartitYearTimelineEntry {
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
  const deptMap = new Map<
    string,
    { departmentId: string; departmentName: string; total: number; resolved: number }
  >();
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
    const deptEntry = deptMap.get(deptKey) || {
      departmentId: cmp.departmentId || '',
      departmentName: cmp.departmentName || 'Umum',
      total: 0,
      resolved: 0,
    };
    deptEntry.total += 1;
    if (cmp.status === 'Selesai') deptEntry.resolved += 1;
    deptMap.set(deptKey, deptEntry);

    const monthNum = parseMonth(cmp.createdAt);
    const bucket = monthBuckets[monthNum - 1];
    if (bucket) {
      bucket.total += 1;
      if (cmp.status === 'Selesai') bucket.resolved += 1;
    }

    cases.push({
      id: cmp.id,
      ticketNumber: cmp.ticketNumber,
      createdAt: cmp.createdAt,
      resolvedAt: cmp.resolvedAt,
      departmentId: cmp.departmentId,
      departmentName: cmp.departmentName,
      category: cmp.category,
      urgency: cmp.urgency,
      subject: cmp.subject,
      status: cmp.status,
      assignedOfficer: cmp.assignedOfficer,
      resolutionNotes: cmp.resolutionNotes,
      authorName: cmp.authorName,
    });
  }

  cases.sort(
    (a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '') ||
      b.ticketNumber.localeCompare(a.ticketNumber)
  );

  const totalCases = complaints.length;
  const resolvedCases = byStatus.Selesai;
  const mediasiCases = byStatus['Mediasi Bipartit'];
  const openCases = totalCases - resolvedCases;
  const resolutionRatePct = totalCases > 0 ? Number(((resolvedCases / totalCases) * 100).toFixed(1)) : 0;

  return {
    year: activeYear,
    periodLabel: `Tahun ${activeYear} (Berjalan)`,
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
    archivedAt: '',
    resetReason: 'Pergantian Tahun Otomatis',
    isCurrentActiveYear: true,
  };
}

export function buildBipartitYearTimeline(
  settings: SystemSettings,
  complaints: Complaint[]
): {
  activeYear: number;
  lastResetAt?: string;
  entries: BipartitYearTimelineEntry[];
} {
  const activeYear = settings.bipartitActiveYear || currentJakartaYear();
  const currentEntry = buildActiveYearBipartitSnapshot(activeYear, complaints);
  const archived: BipartitYearTimelineEntry[] = (settings.bipartitYearlyHistory || [])
    .filter((h) => h.year !== activeYear)
    .map((h) => ({
      ...h,
      isCurrentActiveYear: false,
    }))
    .sort((a, b) => b.year - a.year);

  return {
    activeYear,
    lastResetAt: settings.bipartitLastResetAt,
    entries: [currentEntry, ...archived],
  };
}
