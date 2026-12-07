import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Megaphone,
  MessageSquare,
  Newspaper,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  Vote,
  Wallet,
  X,
} from 'lucide-react';
import { currentJakartaYear, todayJakartaIso } from '../../lib/jakartaTime';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'motion/react';
import { AdminOverviewResponse } from '../../lib/api';
import {
  downloadAccommodatedAspirationsCsv,
  downloadAccommodatedAspirationsPdf,
  filterAccommodatedAspirations,
  formatYearMonthLabel,
  getAccommodatedAspirationMonths,
} from '../../lib/accommodatedAspirationsExport';
import { Department, PublicUser } from '../../types/spm';
import { AdminTab } from './AdminSidebarApp';
import { BipartitHistoryPanel } from './BipartitHistoryPanel';

interface AdminReportsProps {
  data: AdminOverviewResponse;
  onDownloadDepartmentCsv: () => Promise<void> | void;
  onRefresh: () => Promise<void>;
  onNavigateTab: (tab: AdminTab) => void;
}

type ReportSection = 'ringkasan' | 'departemen' | 'advokasi' | 'keuangan_partisipasi';
type DeptSortKey = 'name' | 'activeMembers' | 'totalMembers' | 'complaints' | 'aspirations' | 'duesPotential';

function isOwnerAdminUser(u?: PublicUser | null): boolean {
  if (!u) return false;
  return (
    u.id === 'usr-superadmin' ||
    u.username?.toLowerCase() === 'administrator' ||
    u.memberId?.toUpperCase() === 'SPM-ADM-0000' ||
    u.email?.toLowerCase() === 'administrator@spmfarmasi.or.id'
  );
}

function sanitizeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export const AdminReports: React.FC<AdminReportsProps> = ({
  data,
  onDownloadDepartmentCsv,
  onRefresh,
  onNavigateTab,
}) => {
  const [section, setSection] = useState<ReportSection>('ringkasan');
  const [deptSearch, setDeptSearch] = useState('');
  const [deptCategoryFilter, setDeptCategoryFilter] = useState<string>('Semua');
  const [deptStatusFilter, setDeptStatusFilter] = useState<'Semua' | 'Aktif' | 'Nonaktif'>('Semua');
  const [sortKey, setSortKey] = useState<DeptSortKey>('activeMembers');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [aspReportMonth, setAspReportMonth] = useState<string>('Semua');
  const [aspPdfBusy, setAspPdfBusy] = useState(false);
  const [aspExportFeedback, setAspExportFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!selectedDept) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedDept(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDept]);

  const visibleUsers = useMemo(
    () => data.users.filter((u) => !isOwnerAdminUser(u)),
    [data.users]
  );

  const visibleUserIds = useMemo(() => new Set(visibleUsers.map((u) => u.id)), [visibleUsers]);

  const memberBreakdown = useMemo(() => {
    const aktif = visibleUsers.filter((u) => u.status === 'aktif').length;
    const pending = visibleUsers.filter((u) => u.status === 'pending').length;
    const nonaktif = visibleUsers.filter((u) => u.status === 'nonaktif').length;

    const byRole = {
      anggota: visibleUsers.filter((u) => u.role === 'anggota').length,
      pengurus: visibleUsers.filter((u) => u.role === 'pengurus').length,
      admin: visibleUsers.filter((u) => u.role === 'admin').length,
    };

    const shifts: PublicUser['shift'][] = [
      'Shift 1 (Pagi)',
      'Shift 2 (Siang)',
      'Shift 3 (Malam)',
      'Non-Shift (Office)',
    ];
    const byShift = shifts.map((shift) => ({
      shift,
      count: visibleUsers.filter((u) => u.status === 'aktif' && u.shift === shift).length,
    }));

    const activeRatePct = visibleUsers.length > 0 ? (aktif / visibleUsers.length) * 100 : 0;

    return {
      total: visibleUsers.length,
      aktif,
      pending,
      nonaktif,
      activeRatePct,
      byRole,
      byShift,
    };
  }, [visibleUsers]);

  const officerStats = useMemo(() => {
    const current = data.officers.filter((o) => o.isCurrent).length;
    const past = data.officers.length - current;
    return { total: data.officers.length, current, past };
  }, [data.officers]);

  const advocacyStats = useMemo(() => {
    const complaints = data.complaints;
    const resolved = complaints.filter((c) => c.status === 'Selesai').length;
    const open = complaints.length - resolved;
    const resolutionRatePct = complaints.length > 0 ? (resolved / complaints.length) * 100 : 0;

    const complaintStatuses: Array<'Diajukan' | 'Verifikasi' | 'Mediasi Bipartit' | 'Selesai'> = [
      'Diajukan',
      'Verifikasi',
      'Mediasi Bipartit',
      'Selesai',
    ];
    const byComplaintStatus = complaintStatuses.map((status) => ({
      status,
      count: complaints.filter((c) => c.status === status).length,
    }));

    const complaintCategories: Array<
      'Upah & Lembur' | 'Keselamatan Kerja (K3)' | 'Status Kerja & Mutasi' | 'Disiplin & SP' | 'Lainnya'
    > = [
      'Upah & Lembur',
      'Keselamatan Kerja (K3)',
      'Status Kerja & Mutasi',
      'Disiplin & SP',
      'Lainnya',
    ];
    const byComplaintCategory = complaintCategories.map((category) => ({
      category,
      total: complaints.filter((c) => c.category === category).length,
      resolved: complaints.filter((c) => c.category === category && c.status === 'Selesai').length,
    }));

    const byUrgency = {
      Mendesak: complaints.filter((c) => c.urgency === 'Mendesak').length,
      Tinggi: complaints.filter((c) => c.urgency === 'Tinggi').length,
      Normal: complaints.filter((c) => c.urgency === 'Normal').length,
    };

    const aspirations = data.aspirations;
    const aspBaru = aspirations.filter((a) => a.status === 'Baru').length;
    const aspDitinjau = aspirations.filter((a) => a.status === 'Ditinjau').length;
    const aspDiakomodasi = aspirations.filter((a) => a.status === 'Diakomodasi').length;
    const aspAnonim = aspirations.filter((a) => a.isAnonymous).length;
    const aspAccommodatedPct = aspirations.length > 0 ? (aspDiakomodasi / aspirations.length) * 100 : 0;

    const consultations = data.consultations;
    const consWaiting = consultations.filter((c) => c.status === 'Menunggu Balasan').length;
    const consActive = consultations.filter((c) => c.status === 'Aktif').length;
    const consClosed = consultations.filter((c) => c.status === 'Ditutup').length;

    return {
      complaintsTotal: complaints.length,
      complaintsResolved: resolved,
      complaintsOpen: open,
      resolutionRatePct,
      byComplaintStatus,
      byComplaintCategory,
      byUrgency,
      aspirationsTotal: aspirations.length,
      aspBaru,
      aspDitinjau,
      aspDiakomodasi,
      aspAnonim,
      aspAccommodatedPct,
      consultationsTotal: consultations.length,
      consWaiting,
      consActive,
      consClosed,
    };
  }, [data.aspirations, data.complaints, data.consultations]);

  const financeAndDuesStats = useMemo(() => {
    const entries = data.financeEntries;
    const totalIncome = entries
      .filter((f) => f.type === 'pemasukan')
      .reduce((s, f) => s + f.amount, 0);
    const totalExpense = entries
      .filter((f) => f.type === 'pengeluaran')
      .reduce((s, f) => s + f.amount, 0);
    const netBalance = totalIncome - totalExpense;

    const categoryMap = new Map<string, { income: number; expense: number; count: number }>();
    for (const entry of entries) {
      const key = entry.category || 'Lainnya';
      const cur = categoryMap.get(key) || { income: 0, expense: 0, count: 0 };
      if (entry.type === 'pemasukan') cur.income += entry.amount;
      else cur.expense += entry.amount;
      cur.count += 1;
      categoryMap.set(key, cur);
    }
    const byFinanceCategory = Array.from(categoryMap.entries())
      .map(([category, vals]) => ({ category, ...vals }))
      .sort((a, b) => b.income + b.expense - (a.income + a.expense));

    const visibleDues = (data.dues || []).filter((d) => visibleUserIds.has(d.userId));
    const duesPaid = visibleDues.filter((d) => d.status === 'Lunas');
    const duesPending = visibleDues.filter((d) => d.status === 'Menunggu Verifikasi');
    const duesArrears = visibleDues.filter((d) => d.status === 'Tertunggak');
    const duesPaidAmount = duesPaid.reduce((s, d) => s + d.amount, 0);
    const duesPendingAmount = duesPending.reduce((s, d) => s + d.amount, 0);
    const duesArrearsAmount = duesArrears.reduce((s, d) => s + d.amount, 0);
    const duesCollectionRatePct =
      visibleDues.length > 0 ? (duesPaid.length / visibleDues.length) * 100 : 0;

    const monthlyPotentialDues =
      memberBreakdown.aktif * (data.settings.monthlyDuesAmount > 0 ? data.settings.monthlyDuesAmount : 25000);

    return {
      entryCount: entries.length,
      totalIncome,
      totalExpense,
      netBalance,
      byFinanceCategory,
      duesTotalCount: visibleDues.length,
      duesPaidCount: duesPaid.length,
      duesPendingCount: duesPending.length,
      duesArrearsCount: duesArrears.length,
      duesPaidAmount,
      duesPendingAmount,
      duesArrearsAmount,
      duesCollectionRatePct,
      monthlyPotentialDues,
    };
  }, [data.dues, data.financeEntries, data.settings.monthlyDuesAmount, memberBreakdown.aktif, visibleUserIds]);

  const participationStats = useMemo(() => {
    const activePolls = data.polls.filter((p) => p.active).length;
    const totalVotes = data.polls.reduce(
      (s, poll) => s + poll.options.reduce((os, o) => os + o.votes, 0),
      0
    );
    const latestPoll = data.polls[0];
    const latestPollVotes = latestPoll
      ? latestPoll.options.reduce((s, o) => s + o.votes, 0)
      : 0;

    const openEvents = data.events.filter((ev) => ev.status === 'terbuka').length;
    const totalEventQuota = data.events.reduce((s, ev) => s + (ev.quota || 0), 0);
    const totalEventRegistrants = data.events.reduce(
      (s, ev) => s + ev.registeredUserIds.length + ev.registeredGuests.length,
      0
    );

    const activeAnnouncements = data.announcements.filter((a) => a.active).length;
    const importantAnnouncements = data.announcements.filter(
      (a) => a.active && a.priority === 'penting'
    ).length;
    const unreadContacts = data.contactMessages.filter((m) => m.status === 'Belum Dibaca').length;

    return {
      pollsTotal: data.polls.length,
      activePolls,
      totalVotes,
      latestPoll,
      latestPollVotes,
      eventsTotal: data.events.length,
      openEvents,
      totalEventQuota,
      totalEventRegistrants,
      newsTotal: data.news.length,
      announcementsTotal: data.announcements.length,
      activeAnnouncements,
      importantAnnouncements,
      documentsTotal: data.documents.length,
      pkbPeriodsTotal: (data.pkbPeriods || []).length,
      mediaTotal: data.mediaAssets.length,
      contactTotal: data.contactMessages.length,
      unreadContacts,
    };
  }, [
    data.announcements,
    data.contactMessages,
    data.documents.length,
    data.events,
    data.mediaAssets.length,
    data.news.length,
    data.pkbPeriods,
    data.polls,
  ]);

  const departmentRows = useMemo(() => {
    const duesRate = data.settings.monthlyDuesAmount > 0 ? data.settings.monthlyDuesAmount : 25000;
    return data.departments.map((dept) => {
      const deptUsers = visibleUsers.filter((u) => u.departmentId === dept.id);
      const activeMembers = deptUsers.filter((u) => u.status === 'aktif').length;
      const pendingMembers = deptUsers.filter((u) => u.status === 'pending').length;
      const nonaktifMembers = deptUsers.filter((u) => u.status === 'nonaktif').length;
      const totalMembersInDept = deptUsers.length;

      const deptComplaints = data.complaints.filter((c) => c.departmentId === dept.id);
      const resolvedComplaints = deptComplaints.filter((c) => c.status === 'Selesai').length;
      const openComplaints = deptComplaints.length - resolvedComplaints;

      const deptAspirations = data.aspirations.filter((a) => a.departmentId === dept.id);
      const accommodatedAspirations = deptAspirations.filter(
        (a) => a.status === 'Diakomodasi'
      ).length;

      const deptOfficers = data.officers.filter(
        (o) => o.isCurrent && o.departmentId === dept.id
      ).length;

      const sharePct =
        memberBreakdown.aktif > 0 ? (activeMembers / memberBreakdown.aktif) * 100 : 0;

      return {
        dept,
        deptUsers,
        activeMembers,
        pendingMembers,
        nonaktifMembers,
        totalMembersInDept,
        sharePct,
        complaintsTotal: deptComplaints.length,
        resolvedComplaints,
        openComplaints,
        aspirationsTotal: deptAspirations.length,
        accommodatedAspirations,
        deptOfficers,
        duesPotential: activeMembers * duesRate,
      };
    });
  }, [
    data.aspirations,
    data.complaints,
    data.departments,
    data.officers,
    data.settings.monthlyDuesAmount,
    memberBreakdown.aktif,
    visibleUsers,
  ]);

  const categories = useMemo(() => {
    return Array.from(
      new Set([
        'Operasional & Produksi',
        'Kualitas & Riset',
        'Teknik & Logistik',
        'Korporat & Pendukung',
        ...data.departments.map((d) => d.category).filter(Boolean),
      ])
    );
  }, [data.departments]);

  const categorySummary = useMemo(() => {
    return categories.map((cat) => {
      const rows = departmentRows.filter((r) => r.dept.category === cat);
      const activeDeptCount = rows.filter((r) => r.dept.active).length;
      const activeMembers = rows.reduce((s, r) => s + r.activeMembers, 0);
      const totalMembers = rows.reduce((s, r) => s + r.totalMembersInDept, 0);
      const complaints = rows.reduce((s, r) => s + r.complaintsTotal, 0);
      const resolvedComplaints = rows.reduce((s, r) => s + r.resolvedComplaints, 0);
      const aspirations = rows.reduce((s, r) => s + r.aspirationsTotal, 0);
      const duesPotential = rows.reduce((s, r) => s + r.duesPotential, 0);
      const sharePct =
        memberBreakdown.aktif > 0 ? (activeMembers / memberBreakdown.aktif) * 100 : 0;
      return {
        category: cat,
        shortLabel: cat.split('&')[0].trim(),
        deptCount: rows.length,
        activeDeptCount,
        activeMembers,
        totalMembers,
        complaints,
        resolvedComplaints,
        aspirations,
        duesPotential,
        sharePct,
      };
    });
  }, [categories, departmentRows, memberBreakdown.aktif]);

  const filteredDepartmentRows = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    const filtered = departmentRows.filter((row) => {
      const matchCat = deptCategoryFilter === 'Semua' || row.dept.category === deptCategoryFilter;
      const matchStatus =
        deptStatusFilter === 'Semua' ||
        (deptStatusFilter === 'Aktif' ? row.dept.active : !row.dept.active);
      const matchQuery =
        !q ||
        row.dept.name.toLowerCase().includes(q) ||
        row.dept.code.toLowerCase().includes(q) ||
        row.dept.coordinatorName.toLowerCase().includes(q) ||
        row.dept.representativeName.toLowerCase().includes(q);
      return matchCat && matchStatus && matchQuery;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.dept.name.localeCompare(b.dept.name, 'id');
      else if (sortKey === 'activeMembers') cmp = a.activeMembers - b.activeMembers;
      else if (sortKey === 'totalMembers') cmp = a.totalMembersInDept - b.totalMembersInDept;
      else if (sortKey === 'complaints') cmp = a.complaintsTotal - b.complaintsTotal;
      else if (sortKey === 'aspirations') cmp = a.aspirationsTotal - b.aspirationsTotal;
      else cmp = a.duesPotential - b.duesPotential;
      return sortAsc ? cmp : -cmp;
    });
  }, [deptCategoryFilter, deptSearch, deptStatusFilter, departmentRows, sortAsc, sortKey]);

  const activeDeptsCount = data.departments.filter((d) => d.active).length;
  const avgMembersPerActiveDept =
    activeDeptsCount > 0 ? (memberBreakdown.aktif / activeDeptsCount).toFixed(1) : '0.0';
  const largestDept = useMemo(() => {
    if (departmentRows.length === 0) return null;
    return [...departmentRows].sort((a, b) => b.activeMembers - a.activeMembers)[0];
  }, [departmentRows]);

  const handleSort = (key: DeptSortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'name');
    }
  };

  const handleExportFullReportCsv = () => {
    const today = todayJakartaIso();
    const headers = [
      'Kode Dept',
      'Nama Departemen',
      'Kategori Unit',
      'Status Unit',
      'Koordinator',
      'No. Telp Koordinator',
      'Perwakilan',
      'Anggota Aktif',
      'Anggota Pending',
      'Anggota Nonaktif',
      'Total Akun Dept',
      'Porsi Anggota Aktif (%)',
      'Pengaduan Total',
      'Pengaduan Selesai',
      'Pengaduan Berjalan',
      'Aspirasi Total',
      'Aspirasi Diakomodasi',
      'Potensi Iuran Bulanan (IDR)',
    ];

    const rows = filteredDepartmentRows.map((row) =>
      [
        sanitizeCsvCell(row.dept.code),
        sanitizeCsvCell(row.dept.name),
        sanitizeCsvCell(row.dept.category),
        sanitizeCsvCell(row.dept.active ? 'Aktif' : 'Nonaktif'),
        sanitizeCsvCell(row.dept.coordinatorName || '-'),
        sanitizeCsvCell(row.dept.coordinatorPhone || '-'),
        sanitizeCsvCell(row.dept.representativeName || '-'),
        row.activeMembers,
        row.pendingMembers,
        row.nonaktifMembers,
        row.totalMembersInDept,
        sanitizeCsvCell(row.sharePct.toFixed(2)),
        row.complaintsTotal,
        row.resolvedComplaints,
        row.openComplaints,
        row.aspirationsTotal,
        row.accommodatedAspirations,
        row.duesPotential,
      ].join(',')
    );

    const csv = '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-statistik-lengkap-spm-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleRefreshClick = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const accommodatedMonths = useMemo(
    () => getAccommodatedAspirationMonths(data.aspirations),
    [data.aspirations]
  );

  const effectiveAspReportMonth =
    aspReportMonth !== 'Semua' && !accommodatedMonths.includes(aspReportMonth)
      ? 'Semua'
      : aspReportMonth;

  const accommodatedItems = useMemo(
    () => filterAccommodatedAspirations(data.aspirations, effectiveAspReportMonth),
    [data.aspirations, effectiveAspReportMonth]
  );

  const handleDownloadAccommodatedCsv = () => {
    setAspExportFeedback(null);
    const count = downloadAccommodatedAspirationsCsv({
      aspirations: data.aspirations,
      allAspirationsCount: data.aspirations.length,
      settings: data.settings,
      monthFilter: effectiveAspReportMonth,
    });
    if (count === 0) {
      setAspExportFeedback({
        type: 'err',
        text: 'Belum ada aspirasi berstatus Diakomodasi untuk periode yang dipilih.',
      });
      return;
    }
    const periodInfo =
      effectiveAspReportMonth === 'Semua'
        ? 'semua periode'
        : `bulan ${formatYearMonthLabel(effectiveAspReportMonth)}`;
    setAspExportFeedback({
      type: 'ok',
      text: `Lampiran CSV (${count} aspirasi Diakomodasi, ${periodInfo}) berhasil diunduh.`,
    });
  };

  const handleDownloadAccommodatedPdf = async () => {
    setAspExportFeedback(null);
    setAspPdfBusy(true);
    try {
      const count = await downloadAccommodatedAspirationsPdf({
        aspirations: data.aspirations,
        allAspirationsCount: data.aspirations.length,
        settings: data.settings,
        monthFilter: effectiveAspReportMonth,
      });
      if (count === 0) {
        setAspExportFeedback({
          type: 'err',
          text: 'Belum ada aspirasi berstatus Diakomodasi untuk periode yang dipilih.',
        });
        return;
      }
      const periodInfo =
        effectiveAspReportMonth === 'Semua'
          ? 'semua periode'
          : `bulan ${formatYearMonthLabel(effectiveAspReportMonth)}`;
      setAspExportFeedback({
        type: 'ok',
        text: `Lampiran PDF (${count} aspirasi Diakomodasi, ${periodInfo}) berhasil diunduh.`,
      });
    } catch (err) {
      setAspExportFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat file PDF ringkasan aspirasi.',
      });
    } finally {
      setAspPdfBusy(false);
    }
  };

  const selectedDeptDetail = useMemo(() => {
    if (!selectedDept) return null;
    const row = departmentRows.find((r) => r.dept.id === selectedDept.id);
    const complaints = data.complaints.filter((c) => c.departmentId === selectedDept.id);
    const aspirations = data.aspirations.filter((a) => a.departmentId === selectedDept.id);
    const officers = data.officers.filter(
      (o) => o.isCurrent && o.departmentId === selectedDept.id
    );
    return { row, complaints, aspirations, officers };
  }, [data.aspirations, data.complaints, data.officers, departmentRows, selectedDept]);

  return (
    <div className="space-y-6">
      {/* Header & Tombol Ekspor */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-blue-900">
            Periode Kepengurusan {data.settings.activePeriod}
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            Laporan dan Statistik Organisasi Lengkap
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Analisis menyeluruh keanggotaan lintas {data.departments.length} departemen, penyelesaian advokasi, keuangan &amp; iuran, serta partisipasi anggota.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefreshClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
          <button
            type="button"
            onClick={handleExportFullReportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Ekspor Statistik Detail (CSV)
          </button>
          <button
            type="button"
            onClick={() => onDownloadDepartmentCsv()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-950"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV Departemen
          </button>
        </div>
      </div>

      {/* Ringkasan KPI Utama (6 Kartu) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Keanggotaan &amp; Kepengurusan</p>
            <Users className="h-4 w-4 text-blue-900" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {memberBreakdown.aktif.toLocaleString('id-ID')}
            </p>
            <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
              {memberBreakdown.activeRatePct.toFixed(1)}% aktif
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Total terdaftar: <strong className="text-slate-700">{memberBreakdown.total}</strong> · Pending:{' '}
            <strong className="text-amber-700">{memberBreakdown.pending}</strong> · Nonaktif:{' '}
            <strong className="text-slate-700">{memberBreakdown.nonaktif}</strong> · Pengurus aktif:{' '}
            <strong className="text-blue-900">{officerStats.current}</strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Cakupan Departemen &amp; Unit</p>
            <Building2 className="h-4 w-4 text-blue-900" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {activeDeptsCount} / {data.departments.length}
            </p>
            <span className="font-mono text-xs font-semibold text-blue-900 tabular-nums">
              ~{avgMembersPerActiveDept} org/unit
            </span>
          </div>
          <p className="mt-1.5 truncate text-[11px] text-slate-500">
            Terbesar:{' '}
            <strong className="text-slate-700">
              {largestDept
                ? `${largestDept.dept.name} (${largestDept.activeMembers} org)`
                : '-'}
            </strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              Penyelesaian Bipartit ({data.settings.bipartitActiveYear || currentJakartaYear()})
            </p>
            <ShieldAlert className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {advocacyStats.complaintsResolved} / {advocacyStats.complaintsTotal}
            </p>
            <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
              {advocacyStats.resolutionRatePct.toFixed(1)}% selesai
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Berjalan: <strong className="text-amber-700">{advocacyStats.complaintsOpen}</strong> · Mendesak:{' '}
            <strong className="text-red-700">{advocacyStats.byUrgency.Mendesak}</strong> · Arsip tahunan:{' '}
            <strong className="text-slate-700">{(data.settings.bipartitYearlyHistory || []).length} thn</strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Aspirasi &amp; Konsultasi Anggota</p>
            <MessageSquare className="h-4 w-4 text-teal-700" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {advocacyStats.aspirationsTotal} Aspirasi
            </p>
            <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
              {advocacyStats.aspAccommodatedPct.toFixed(1)}% diakomodasi
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Baru: <strong className="text-slate-700">{advocacyStats.aspBaru}</strong> · Ditinjau:{' '}
            <strong className="text-blue-900">{advocacyStats.aspDitinjau}</strong> · Konsultasi:{' '}
            <strong className="text-slate-700">{advocacyStats.consultationsTotal}</strong> ({advocacyStats.consWaiting} tunggu)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Saldo Kas &amp; Realisasi Iuran</p>
            <Wallet className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
              {formatRupiah(financeAndDuesStats.netBalance)}
            </p>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {financeAndDuesStats.duesCollectionRatePct.toFixed(1)}% iuran lunas
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Masuk: <strong className="text-emerald-700">{formatRupiah(financeAndDuesStats.totalIncome)}</strong> · Keluar:{' '}
            <strong className="text-rose-700">{formatRupiah(financeAndDuesStats.totalExpense)}</strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Partisipasi E-Voting &amp; Agenda</p>
            <Vote className="h-4 w-4 text-indigo-700" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {participationStats.totalVotes.toLocaleString('id-ID')} Suara
            </p>
            <span className="font-mono text-xs font-semibold text-indigo-700 tabular-nums">
              {participationStats.activePolls} voting aktif
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Agenda: <strong className="text-slate-700">{participationStats.eventsTotal}</strong> ({participationStats.totalEventRegistrants} peserta) · Pesan belum dibaca:{' '}
            <strong className="text-amber-700">{participationStats.unreadContacts}</strong>
          </p>
        </div>
      </div>

      {/* Tab Navigasi Sub-Laporan */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {[
          { id: 'ringkasan' as const, label: 'Ringkasan & Grafik Kategori', icon: Activity },
          { id: 'departemen' as const, label: `Rincian ${data.departments.length} Departemen`, icon: Building2 },
          { id: 'advokasi' as const, label: 'Statistik Advokasi & Keanggotaan', icon: ShieldAlert },
          { id: 'keuangan_partisipasi' as const, label: 'Keuangan, Iuran, Voting & Konten', icon: Wallet },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: RINGKASAN & GRAFIK KATEGORI */}
      {section === 'ringkasan' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Grafik Anggota, Aspirasi &amp; Pengaduan per Kategori Unit
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Perbandingan distribusi anggota aktif dan volume tindak lanjut antar kelompok departemen.
                  </p>
                </div>
              </div>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={categorySummary}
                    margin={{ top: 10, right: 16, left: -12, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        fontSize: '12px',
                        borderRadius: '8px',
                        borderColor: '#e2e8f0',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="activeMembers"
                      name="Anggota Aktif"
                      fill="#1e3a8a"
                      radius={[4, 4, 0, 0]}
                      barSize={32}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="aspirations"
                      name="Aspirasi"
                      fill="#0d9488"
                      radius={[4, 4, 0, 0]}
                      barSize={18}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="complaints"
                      name="Pengaduan"
                      fill="#d97706"
                      radius={[4, 4, 0, 0]}
                      barSize={18}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Komposisi Shift &amp; Peran Anggota</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sebaran anggota aktif berdasarkan jadwal kerja pabrik/kantor serta struktur peran akun.
                </p>
              </div>

              <div className="space-y-2.5">
                {memberBreakdown.byShift.map((item) => {
                  const pct =
                    memberBreakdown.aktif > 0 ? (item.count / memberBreakdown.aktif) * 100 : 0;
                  return (
                    <div key={item.shift} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{item.shift}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {item.count.toLocaleString('id-ID')} ({pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, Math.max(pct > 0 ? 4 : 0, pct))}%` }}
                          transition={{ duration: 0.4, ease: 'easeOut' }}
                          className="h-full rounded-full bg-blue-900"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Distribusi Peran Akun Sistem
                </p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Anggota</p>
                    <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                      {memberBreakdown.byRole.anggota}
                    </p>
                  </div>
                  <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-2.5">
                    <p className="text-[11px] text-blue-900">Pengurus</p>
                    <p className="mt-0.5 font-mono text-base font-bold text-blue-900 tabular-nums">
                      {memberBreakdown.byRole.pengurus}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Admin</p>
                    <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
                      {memberBreakdown.byRole.admin}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Tabel Rekapitulasi per Kategori Unit */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900">Rekapitulasi per Kategori Unit</h2>
              <button
                type="button"
                onClick={() => setSection('departemen')}
                className="text-xs font-semibold text-blue-900 hover:underline"
              >
                Lihat Semua {data.departments.length} Departemen →
              </button>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kategori Unit</th>
                  <th className="px-4 py-3 text-right">Unit (Aktif/Total)</th>
                  <th className="px-4 py-3 text-right">Anggota Aktif</th>
                  <th className="px-4 py-3 text-right">Porsi (%)</th>
                  <th className="px-4 py-3 text-right">Aspirasi</th>
                  <th className="px-4 py-3 text-right">Pengaduan (Selesai)</th>
                  <th className="px-4 py-3 text-right">Potensi Iuran / Bln</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {categorySummary.map((row) => (
                  <tr key={row.category} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{row.category}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {row.activeDeptCount} / {row.deptCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {row.activeMembers.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-900">
                      {row.sharePct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-teal-700">
                      {row.aspirations}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {row.complaints} ({row.resolvedComplaints})
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700">
                      {formatRupiah(row.duesPotential)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <td className="px-4 py-3">Total Keseluruhan</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {activeDeptsCount} / {data.departments.length}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {memberBreakdown.aktif.toLocaleString('id-ID')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-blue-900">100.0%</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-teal-700">
                    {advocacyStats.aspirationsTotal}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {advocacyStats.complaintsTotal} ({advocacyStats.complaintsResolved})
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                    {formatRupiah(financeAndDuesStats.monthlyPotentialDues)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: RINCIAN SEMUA DEPARTEMEN */}
      {section === 'departemen' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="relative lg:col-span-5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={deptSearch}
                  onChange={(e) => setDeptSearch(e.target.value)}
                  placeholder="Cari nama departemen, kode unit, koordinator, atau perwakilan..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <select
                value={deptCategoryFilter}
                onChange={(e) => setDeptCategoryFilter(e.target.value)}
                aria-label="Filter kategori unit departemen"
                className="lg:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Kategori Unit ({data.departments.length})</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={deptStatusFilter}
                onChange={(e) =>
                  setDeptStatusFilter(e.target.value as 'Semua' | 'Aktif' | 'Nonaktif')
                }
                aria-label="Filter status unit departemen"
                className="lg:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Status</option>
                <option value="Aktif">Hanya Unit Aktif ({activeDeptsCount})</option>
                <option value="Nonaktif">Unit Nonaktif ({data.departments.length - activeDeptsCount})</option>
              </select>
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500">
              Menampilkan <strong className="text-slate-800">{filteredDepartmentRows.length}</strong> dari{' '}
              {data.departments.length} departemen. Klik baris atau tombol Detail untuk melihat rincian program kerja, koordinator, dan anggota unit.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Departemen &amp; Koordinator
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Kategori &amp; Status</th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('activeMembers')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Anggota Aktif
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('totalMembers')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Total / Pending
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('aspirations')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Aspirasi
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('complaints')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Pengaduan
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('duesPotential')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Potensi Iuran / Bln
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">Rincian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDepartmentRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      Tidak ada departemen yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredDepartmentRows.map((row) => (
                    <tr
                      key={row.dept.id}
                      onClick={() => setSelectedDept(row.dept)}
                      className="cursor-pointer transition-colors hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-2">
                          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                            {row.dept.code}
                          </span>
                          <span className="font-semibold text-slate-900">{row.dept.name}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Koord: {row.dept.coordinatorName || '-'} · Perwakilan:{' '}
                          {row.dept.representativeName || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="text-slate-700">{row.dept.category}</p>
                        <span
                          className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            row.dept.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {row.dept.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900">
                          {row.activeMembers.toLocaleString('id-ID')}
                        </p>
                        <p className="text-[11px] text-blue-900">{row.sharePct.toFixed(1)}%</p>
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-slate-700">
                        <p>{row.totalMembersInDept.toLocaleString('id-ID')}</p>
                        <p className="text-[11px] text-amber-700">
                          {row.pendingMembers > 0 ? `${row.pendingMembers} pending` : '0 pending'}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono tabular-nums">
                        <p className="font-semibold text-teal-700">{row.aspirationsTotal}</p>
                        <p className="text-[11px] text-slate-500">
                          {row.accommodatedAspirations} diakomodasi
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono tabular-nums">
                        <p className="font-semibold text-slate-900">{row.complaintsTotal}</p>
                        <p className="text-[11px] text-emerald-700">
                          {row.resolvedComplaints} selesai · {row.openComplaints} aktif
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono font-semibold tabular-nums text-emerald-700">
                        {formatRupiah(row.duesPotential)}
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDept(row.dept);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-blue-900 hover:bg-blue-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: STATISTIK ADVOKASI & KEANGGOTAAN */}
      {section === 'advokasi' && (
        <div className="space-y-6">
          <BipartitHistoryPanel settings={data.settings} complaints={data.complaints} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Rincian Status &amp; Kategori Pengaduan</h2>
                <p className="text-xs text-slate-500">
                  Total {advocacyStats.complaintsTotal} pengaduan tercatat, {advocacyStats.complaintsResolved} selesai ditangani.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('pengaduan')}
                className="text-xs font-semibold text-blue-900 hover:underline"
              >
                Kelola Pengaduan →
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Berdasarkan Tahap Penanganan</p>
              {advocacyStats.byComplaintStatus.map((item) => {
                const pct =
                  advocacyStats.complaintsTotal > 0
                    ? (item.count / advocacyStats.complaintsTotal) * 100
                    : 0;
                const barColor =
                  item.status === 'Selesai'
                    ? 'bg-emerald-600'
                    : item.status === 'Mediasi Bipartit'
                      ? 'bg-blue-800'
                      : item.status === 'Verifikasi'
                        ? 'bg-amber-500'
                        : 'bg-slate-600';
                return (
                  <div key={item.status} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700">{item.status}</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {item.count} kasus ({pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, Math.max(item.count > 0 ? 5 : 0, pct))}%` }}
                        transition={{ duration: 0.4, ease: 'easeOut' }}
                        className={`h-full rounded-full ${barColor}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                Berdasarkan Topik Kasus
              </p>
              <div className="divide-y divide-slate-100 text-xs">
                {advocacyStats.byComplaintCategory.map((item) => (
                  <div key={item.category} className="flex items-center justify-between py-2">
                    <span className="font-medium text-slate-800">{item.category}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      <strong className="text-slate-900">{item.total}</strong> kasus ·{' '}
                      <span className="text-emerald-700">{item.resolved} selesai</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Statistik Aspirasi &amp; Konsultasi</h2>
                  <p className="text-xs text-slate-500">
                    Rekap penyampaian aspirasi unit dan layanan konsultasi anggota.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('aspirasi')}
                  className="text-xs font-semibold text-blue-900 hover:underline"
                >
                  Kelola Aspirasi →
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Aspirasi Baru</p>
                  <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {advocacyStats.aspBaru}
                  </p>
                </div>
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                  <p className="text-[11px] text-blue-900">Ditinjau</p>
                  <p className="mt-1 font-mono text-xl font-bold text-blue-900 tabular-nums">
                    {advocacyStats.aspDitinjau}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                  <p className="text-[11px] text-emerald-700">Diakomodasi</p>
                  <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                    {advocacyStats.aspDiakomodasi}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600">
                Dari {advocacyStats.aspirationsTotal} aspirasi masuk,{' '}
                <strong>{advocacyStats.aspAnonim}</strong> disampaikan secara anonim.
              </p>

              {/* Unduh Lampiran Laporan Bulanan Pengurus */}
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-bold text-emerald-950">
                      Lampiran Laporan Bulanan Pengurus
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Unduh ringkasan resmi aspirasi yang telah berstatus{' '}
                      <span className="font-semibold">Diakomodasi</span> beserta tanggapan dan PIC.
                    </p>
                  </div>
                  {accommodatedMonths.length > 0 && (
                    <select
                      aria-label="Filter bulan lampiran aspirasi diakomodasi"
                      value={effectiveAspReportMonth}
                      onChange={(e) => {
                        setAspReportMonth(e.target.value);
                        setAspExportFeedback(null);
                      }}
                      className="rounded-md border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-950 focus:border-emerald-700 focus:outline-none"
                    >
                      <option value="Semua">
                        Semua Bulan ({advocacyStats.aspDiakomodasi})
                      </option>
                      {accommodatedMonths.map((ym) => (
                        <option key={ym} value={ym}>
                          {formatYearMonthLabel(ym)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={accommodatedItems.length === 0 || aspPdfBusy}
                    onClick={handleDownloadAccommodatedPdf}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {aspPdfBusy
                      ? 'Menyiapkan PDF...'
                      : `Unduh Lampiran PDF (${accommodatedItems.length})`}
                  </button>
                  <button
                    type="button"
                    disabled={accommodatedItems.length === 0}
                    onClick={handleDownloadAccommodatedCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Unduh Lampiran CSV ({accommodatedItems.length})
                  </button>
                </div>

                {aspExportFeedback && (
                  <p
                    className={`text-[11px] font-medium ${
                      aspExportFeedback.type === 'err' ? 'text-red-700' : 'text-emerald-800'
                    }`}
                  >
                    {aspExportFeedback.text}
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Layanan Konsultasi Anggota ({advocacyStats.consultationsTotal} Tiket)
                </p>
                <div className="grid grid-cols-3 gap-3 text-center text-xs">
                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2.5">
                    <p className="text-[11px] text-amber-800">Menunggu Balasan</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-amber-800 tabular-nums">
                      {advocacyStats.consWaiting}
                    </p>
                  </div>
                  <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-2.5">
                    <p className="text-[11px] text-blue-900">Aktif Berjalan</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-blue-900 tabular-nums">
                      {advocacyStats.consActive}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-600">Ditutup</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-slate-800 tabular-nums">
                      {advocacyStats.consClosed}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Struktur Pengurus Periode Berjalan</h3>
                <button
                  type="button"
                  onClick={() => onNavigateTab('pengurus')}
                  className="text-xs font-semibold text-blue-900 hover:underline"
                >
                  Kelola Pengurus →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Award className="h-3.5 w-3.5 text-blue-900" />
                    Pengurus Aktif
                  </div>
                  <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {officerStats.current}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    Arsip / Periode Lalu
                  </div>
                  <p className="mt-1 font-mono text-xl font-bold text-slate-700 tabular-nums">
                    {officerStats.past}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* SECTION 4: KEUANGAN, IURAN, E-VOTING & PUBLIKASI */}
      {section === 'keuangan_partisipasi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Rekapitulasi Keuangan Kas &amp; Kategori Transaksi
                  </h2>
                  <p className="text-xs text-slate-500">
                    {financeAndDuesStats.entryCount} transaksi kas tercatat · Potensi iuran rutin:{' '}
                    <strong className="text-slate-700">
                      {formatRupiah(financeAndDuesStats.monthlyPotentialDues)}/bulan
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('keuangan')}
                  className="text-xs font-semibold text-blue-900 hover:underline"
                >
                  Buka Buku Kas →
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Kategori Transaksi</th>
                      <th className="px-3 py-2.5 text-right">Jml</th>
                      <th className="px-3 py-2.5 text-right">Pemasukan</th>
                      <th className="px-3 py-2.5 text-right">Pengeluaran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {financeAndDuesStats.byFinanceCategory.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                          Belum ada transaksi keuangan tercatat.
                        </td>
                      </tr>
                    ) : (
                      financeAndDuesStats.byFinanceCategory.map((cat) => (
                        <tr key={cat.category}>
                          <td className="px-3 py-2.5 font-medium text-slate-900">{cat.category}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                            {cat.count}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                            {cat.income > 0 ? formatRupiah(cat.income) : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-rose-700">
                            {cat.expense > 0 ? formatRupiah(cat.expense) : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Status Pembayaran Iuran Anggota</h2>
                <p className="text-xs text-slate-500">
                  Total {financeAndDuesStats.duesTotalCount} catatan iuran terverifikasi lintas anggota.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                  <div>
                    <p className="font-semibold text-emerald-900">Lunas ({financeAndDuesStats.duesPaidCount} catatan)</p>
                    <p className="text-[11px] text-emerald-700">
                      {financeAndDuesStats.duesCollectionRatePct.toFixed(1)}% dari total tagihan
                    </p>
                  </div>
                  <p className="font-mono font-bold text-emerald-800 tabular-nums">
                    {formatRupiah(financeAndDuesStats.duesPaidAmount)}
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                  <div>
                    <p className="font-semibold text-amber-900">
                      Menunggu Verifikasi ({financeAndDuesStats.duesPendingCount} catatan)
                    </p>
                    <p className="text-[11px] text-amber-700">Perlu konfirmasi bendahara</p>
                  </div>
                  <p className="font-mono font-bold text-amber-800 tabular-nums">
                    {formatRupiah(financeAndDuesStats.duesPendingAmount)}
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50/50 p-3">
                  <div>
                    <p className="font-semibold text-red-900">
                      Tertunggak ({financeAndDuesStats.duesArrearsCount} catatan)
                    </p>
                    <p className="text-[11px] text-red-700">Belum terbayar / potong gaji</p>
                  </div>
                  <p className="font-mono font-bold text-red-800 tabular-nums">
                    {formatRupiah(financeAndDuesStats.duesArrearsAmount)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Statistik E-Voting */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Partisipasi E-Voting Organisasi</h2>
                  <p className="text-xs text-slate-500">
                    {participationStats.pollsTotal} jajak pendapat · Total {participationStats.totalVotes} suara masuk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('voting')}
                  className="text-xs font-semibold text-blue-900 hover:underline"
                >
                  Kelola Voting →
                </button>
              </div>

              <div className="space-y-3">
                {data.polls.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">Belum ada jajak pendapat.</p>
                ) : (
                  data.polls.slice(0, 5).map((poll) => {
                    const votes = poll.options.reduce((s, o) => s + o.votes, 0);
                    const quorum = poll.quorumTarget || memberBreakdown.aktif || 1;
                    const quorumPct = Math.min(100, (votes / quorum) * 100);
                    return (
                      <div key={poll.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{poll.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {poll.category || 'Umum'} · Batas {poll.deadline}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              poll.active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {poll.active ? 'Aktif' : 'Selesai'}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px]">
                          <span className="text-slate-600">
                            <strong className="font-mono text-slate-900">{votes}</strong> suara masuk
                          </span>
                          <span className="font-mono text-blue-900">
                            {quorumPct.toFixed(1)}% dari target {quorum}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(votes > 0 ? 4 : 0, quorumPct)}%` }}
                            transition={{ duration: 0.4, ease: 'easeOut' }}
                            className="h-full rounded-full bg-indigo-700"
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Ringkasan Publikasi, Agenda & Dokumen */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">Statistik Publikasi, Agenda &amp; Arsip</h2>
                <p className="text-xs text-slate-500">
                  Inventaris konten publik, agenda kegiatan, dokumen regulasi PKB, dan pesan kontak.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-blue-900" />
                    Agenda Kegiatan
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {participationStats.eventsTotal} Agenda
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {participationStats.openEvents} terbuka · {participationStats.totalEventRegistrants} pendaftar
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <FolderOpen className="h-3.5 w-3.5 text-blue-900" />
                    Dokumen &amp; PKB
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {participationStats.documentsTotal} Dokumen
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {participationStats.pkbPeriodsTotal} periode PKB · {participationStats.mediaTotal} file media
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Newspaper className="h-3.5 w-3.5 text-blue-900" />
                    Berita &amp; Artikel
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {participationStats.newsTotal} Artikel
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Informasi ketenagakerjaan &amp; berita</p>
                </div>

                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Megaphone className="h-3.5 w-3.5 text-blue-900" />
                    Pengumuman &amp; Kontak
                  </div>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {participationStats.activeAnnouncements} Aktif
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {participationStats.importantAnnouncements} penting · {participationStats.unreadContacts} pesan baru
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Departemen */}
      {selectedDept && selectedDeptDetail?.row && (
        <div
          onClick={() => setSelectedDept(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-dept-modal-title"
            className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-blue-900">
                  {selectedDept.code} · {selectedDept.category}
                </p>
                <h3 id="report-dept-modal-title" className="mt-0.5 text-lg font-bold text-slate-900">
                  {selectedDept.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{selectedDept.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDept(null)}
                aria-label="Tutup rincian departemen"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Anggota Aktif</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {selectedDeptDetail.row.activeMembers}
                </p>
                <p className="text-[11px] text-blue-900">
                  {selectedDeptDetail.row.sharePct.toFixed(1)}% total
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Pengurus Unit</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {selectedDeptDetail.officers.length}
                </p>
                <p className="text-[11px] text-slate-500">Struktur aktif</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Aspirasi Unit</p>
                <p className="mt-1 font-mono text-lg font-bold text-teal-700 tabular-nums">
                  {selectedDeptDetail.aspirations.length}
                </p>
                <p className="text-[11px] text-slate-500">
                  {selectedDeptDetail.row.accommodatedAspirations} diakomodasi
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-slate-500">Pengaduan Unit</p>
                <p className="mt-1 font-mono text-lg font-bold text-amber-700 tabular-nums">
                  {selectedDeptDetail.complaints.length}
                </p>
                <p className="text-[11px] text-emerald-700">
                  {selectedDeptDetail.row.resolvedComplaints} selesai
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Kontak Perwakilan Unit
                </p>
                <p>
                  <span className="text-slate-500">Koordinator:</span>{' '}
                  <strong className="text-slate-900">{selectedDept.coordinatorName || '-'}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Telepon:</span>{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedDept.coordinatorPhone || '-'}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500">Perwakilan:</span>{' '}
                  <strong className="text-slate-900">{selectedDept.representativeName || '-'}</strong>
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Isu Ketenagakerjaan Unit
                </p>
                <p className="leading-relaxed text-slate-700">
                  {selectedDept.laborIssuesSummary || 'Belum ada ringkasan isu tercatat.'}
                </p>
              </div>
            </div>

            {selectedDept.workPrograms && selectedDept.workPrograms.length > 0 && (
              <div className="rounded-lg border border-slate-200 p-3.5 text-xs">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <FileText className="h-3.5 w-3.5 text-blue-900" />
                  Program Kerja Departemen
                </p>
                <ul className="space-y-1.5 text-slate-700">
                  {selectedDept.workPrograms.map((prog, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span>{prog}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedDept(null);
                  onNavigateTab('departemen');
                }}
                className="text-xs font-semibold text-blue-900 hover:underline"
              >
                Kelola Data Departemen →
              </button>
              <button
                type="button"
                onClick={() => setSelectedDept(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
