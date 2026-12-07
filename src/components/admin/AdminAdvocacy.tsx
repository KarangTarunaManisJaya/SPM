import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  Layers,
  LayoutGrid,
  List,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldAlert,
  Tag,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { currentJakartaYear, diffCalendarDaysFromIso, todayJakartaIso } from '../../lib/jakartaTime';
import {
  downloadAccommodatedAspirationsCsv,
  downloadAccommodatedAspirationsPdf,
  filterAccommodatedAspirations,
  formatYearMonthLabel,
  getAccommodatedAspirationMonths,
} from '../../lib/accommodatedAspirationsExport';
import { BipartitHistoryPanel } from './BipartitHistoryPanel';
import {
  Aspiration,
  AspirationCategory,
  AspirationPriority,
  Complaint,
  Consultation,
} from '../../types/spm';

interface AdminAdvocacyProps {
  mode: 'aspirasi' | 'pengaduan';
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

const COMPLAINT_STATUS_ORDER: Record<Complaint['status'], number> = {
  Diajukan: 1,
  Verifikasi: 2,
  'Mediasi Bipartit': 3,
  Selesai: 4,
};

const COMPLAINT_URGENCY_ORDER: Record<Complaint['urgency'], number> = {
  Mendesak: 1,
  Tinggi: 2,
  Normal: 3,
};

const COMPLAINT_CATEGORIES: Complaint['category'][] = [
  'Upah & Lembur',
  'Keselamatan Kerja (K3)',
  'Status Kerja & Mutasi',
  'Disiplin & SP',
  'Lainnya',
];

const COMPLAINT_URGENCIES: Complaint['urgency'][] = ['Mendesak', 'Tinggi', 'Normal'];

const COMPLAINT_STATUSES: Complaint['status'][] = [
  'Diajukan',
  'Verifikasi',
  'Mediasi Bipartit',
  'Selesai',
];

const ASPIRATION_STATUS_ORDER: Record<Aspiration['status'], number> = {
  Baru: 1,
  Ditinjau: 2,
  Diakomodasi: 3,
};

const ASPIRATION_PRIORITY_ORDER: Record<AspirationPriority, number> = {
  Tinggi: 1,
  Normal: 2,
  Rendah: 3,
};

const ASPIRATION_CATEGORIES: AspirationCategory[] = [
  'K3 & Lingkungan Kerja',
  'Kesejahteraan & Fasilitas',
  'Operasional & Shift',
  'PKB & Kebijakan',
  'Lainnya',
];

const ASPIRATION_PRIORITIES: AspirationPriority[] = ['Tinggi', 'Normal', 'Rendah'];

const ASPIRATION_STATUSES: Aspiration['status'][] = ['Baru', 'Ditinjau', 'Diakomodasi'];

function csvEscapeCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\u0000-\u0020]+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function getTicketAgeLabel(createdAt?: string): string {
  if (!createdAt) return '-';
  const calendarDays = diffCalendarDaysFromIso(createdAt);
  if (calendarDays !== null) {
    if (calendarDays <= 0) return 'Hari ini';
    if (calendarDays === 1) return '1 hari lalu';
    return `${calendarDays} hari lalu`;
  }
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return createdAt;
  const diffDays = Math.floor((Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Hari ini';
  if (diffDays === 1) return '1 hari lalu';
  return `${diffDays} hari lalu`;
}

export const AdminAdvocacy: React.FC<AdminAdvocacyProps> = ({ mode, data, onRefresh }) => {
  const [aspStatus, setAspStatus] = useState<Record<string, string>>({});
  const [aspReply, setAspReply] = useState<Record<string, string>>({});
  const [aspCategory, setAspCategory] = useState<Record<string, string>>({});
  const [aspPriority, setAspPriority] = useState<Record<string, string>>({});
  const [aspOfficer, setAspOfficer] = useState<Record<string, string>>({});
  const [aspSchedule, setAspSchedule] = useState<Record<string, string>>({});

  // Separation, Filtering, Grouping & Sorting for Aspirasi
  const [aspSearch, setAspSearch] = useState('');
  const [aspFilterStatus, setAspFilterStatus] = useState<'Semua' | Aspiration['status']>('Semua');
  const [aspFilterDept, setAspFilterDept] = useState<string>('Semua');
  const [aspFilterCategory, setAspFilterCategory] = useState<'Semua' | AspirationCategory | '__uncategorized__'>('Semua');
  const [aspFilterPriority, setAspFilterPriority] = useState<'Semua' | AspirationPriority>('Semua');
  const [aspFilterIdentity, setAspFilterIdentity] = useState<'Semua' | 'terbuka' | 'anonim'>('Semua');
  const [aspFilterReply, setAspFilterReply] = useState<'Semua' | 'belum' | 'sudah'>('Semua');
  const [aspDateFrom, setAspDateFrom] = useState('');
  const [aspDateTo, setAspDateTo] = useState('');
  const [aspSortBy, setAspSortBy] = useState<'priority' | 'newest' | 'oldest' | 'status' | 'department'>('priority');
  const [aspGroupBy, setAspGroupBy] = useState<'none' | 'status' | 'department' | 'category' | 'priority'>('none');
  const [aspViewMode, setAspViewMode] = useState<'cards' | 'table'>('cards');
  const [showAspAdvancedFilters, setShowAspAdvancedFilters] = useState(true);
  const [expandedAspirationId, setExpandedAspirationId] = useState<string | null>(null);
  const [confirmDeleteAspId, setConfirmDeleteAspId] = useState<string | null>(null);

  const [cmpStatus, setCmpStatus] = useState<Record<string, string>>({});
  const [cmpOfficer, setCmpOfficer] = useState<Record<string, string>>({});
  const [cmpNotes, setCmpNotes] = useState<Record<string, string>>({});

  // Separation, Filtering, Grouping & Sorting for Pengaduan
  const [advocacySection, setAdvocacySection] = useState<'semua' | 'pengaduan' | 'konsultasi' | 'riwayat'>('semua');
  const [cmpSearch, setCmpSearch] = useState('');
  const [cmpFilterStatus, setCmpFilterStatus] = useState<'Semua' | Complaint['status']>('Semua');
  const [cmpFilterCategory, setCmpFilterCategory] = useState<'Semua' | Complaint['category']>('Semua');
  const [cmpFilterUrgency, setCmpFilterUrgency] = useState<'Semua' | Complaint['urgency']>('Semua');
  const [cmpFilterDept, setCmpFilterDept] = useState<string>('Semua');
  const [cmpFilterOfficer, setCmpFilterOfficer] = useState<string>('Semua');
  const [cmpDateFrom, setCmpDateFrom] = useState('');
  const [cmpDateTo, setCmpDateTo] = useState('');
  const [cmpSortBy, setCmpSortBy] = useState<
    'newest' | 'oldest' | 'urgency' | 'status' | 'department' | 'ticket'
  >('urgency');
  const [cmpGroupBy, setCmpGroupBy] = useState<
    'none' | 'status' | 'category' | 'department' | 'urgency'
  >('none');
  const [cmpViewMode, setCmpViewMode] = useState<'cards' | 'table'>('cards');
  const [showCmpAdvancedFilters, setShowCmpAdvancedFilters] = useState(true);
  const [expandedComplaintId, setExpandedComplaintId] = useState<string | null>(null);

  const [conReply, setConReply] = useState<Record<string, string>>({});
  const [conSearch, setConSearch] = useState('');
  const [conFilterStatus, setConFilterStatus] = useState<'Semua' | Consultation['status']>('Semua');
  const [conFilterDept, setConFilterDept] = useState('Semua');
  const [conSortBy, setConSortBy] = useState<'priority' | 'newest' | 'oldest'>('priority');

  const [busy, setBusy] = useState(false);
  const [aspReportMonth, setAspReportMonth] = useState<string>('Semua');
  const [aspPdfBusy, setAspPdfBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setNoticeMsg('');
    setConfirmDeleteAspId(null);
  }, [mode]);

  const clearAspirationDraft = (id: string) => {
    setAspStatus((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setAspReply((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setAspCategory((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setAspPriority((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setAspOfficer((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setAspSchedule((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleSaveAspiration = async (asp: Aspiration) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateAspiration(asp.id, {
        status: aspStatus[asp.id] || asp.status,
        officialResponse: aspReply[asp.id] ?? asp.officialResponse ?? '',
        category: aspCategory[asp.id] ?? asp.category ?? '',
        priority: aspPriority[asp.id] ?? asp.priority ?? 'Normal',
        assignedOfficer: aspOfficer[asp.id] ?? asp.assignedOfficer ?? '',
        targetSchedule: aspSchedule[asp.id] ?? asp.targetSchedule ?? '',
      });
      clearAspirationDraft(asp.id);
      setNoticeMsg('Detail tindak lanjut & tanggapan resmi aspirasi berhasil disimpan.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui aspirasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAspiration = async (id: string) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminDeleteAspiration(id);
      setConfirmDeleteAspId(null);
      if (expandedAspirationId === id) setExpandedAspirationId(null);
      setNoticeMsg('Aspirasi berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus aspirasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveComplaint = async (
    id: string,
    currentStatus: string,
    currentOfficer?: string,
    currentNotes?: string
  ) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateComplaint(id, {
        status: cmpStatus[id] || currentStatus,
        assignedOfficer: cmpOfficer[id] ?? currentOfficer ?? '',
        resolutionNotes: cmpNotes[id] ?? currentNotes ?? '',
      });
      setCmpStatus((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setCmpOfficer((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setCmpNotes((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setNoticeMsg('Status pengaduan berhasil diperbarui dan anggota telah menerima notifikasi.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui pengaduan.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplyConsult = async (id: string) => {
    const text = conReply[id]?.trim();
    if (!text) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.replyConsultation(id, text);
      setConReply({ ...conReply, [id]: '' });
      setNoticeMsg('Balasan konsultasi telah dikirimkan kepada anggota.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim balasan konsultasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeConsultStatus = async (id: string, status: Consultation['status']) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateConsultationStatus(id, status);
      setNoticeMsg(`Status konsultasi diperbarui menjadi "${status}".`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status konsultasi.');
    } finally {
      setBusy(false);
    }
  };

  const aspirationsList = useMemo(() => data.aspirations ?? [], [data.aspirations]);
  const complaintsList = useMemo(() => data.complaints ?? [], [data.complaints]);
  const consultationsList = useMemo(() => data.consultations ?? [], [data.consultations]);
  const departmentsList = useMemo(() => data.departments ?? [], [data.departments]);

  const officerSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const off of data.officers ?? []) {
      if (off.isCurrent && off.name.trim()) names.add(off.name.trim());
    }
    for (const u of data.users ?? []) {
      if ((u.role === 'pengurus' || u.role === 'admin') && u.status === 'aktif' && u.name.trim()) {
        if (u.username?.toLowerCase() !== 'administrator') {
          names.add(u.name.trim());
        }
      }
    }
    for (const cmp of complaintsList) {
      if (cmp.assignedOfficer && cmp.assignedOfficer.trim()) {
        names.add(cmp.assignedOfficer.trim());
      }
    }
    for (const asp of aspirationsList) {
      if (asp.assignedOfficer && asp.assignedOfficer.trim()) {
        names.add(asp.assignedOfficer.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [aspirationsList, complaintsList, data.officers, data.users]);

  const complaintDeptOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cmp of complaintsList) {
      const name = cmp.departmentName || 'Umum';
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    for (const d of departmentsList) {
      if (!counts.has(d.name)) counts.set(d.name, 0);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'));
  }, [complaintsList, departmentsList]);

  const complaintStats = useMemo(() => {
    const byStatus: Record<Complaint['status'], number> = {
      Diajukan: 0,
      Verifikasi: 0,
      'Mediasi Bipartit': 0,
      Selesai: 0,
    };
    const byUrgency: Record<Complaint['urgency'], number> = {
      Mendesak: 0,
      Tinggi: 0,
      Normal: 0,
    };
    const byCategory: Record<Complaint['category'], number> = {
      'Upah & Lembur': 0,
      'Keselamatan Kerja (K3)': 0,
      'Status Kerja & Mutasi': 0,
      'Disiplin & SP': 0,
      Lainnya: 0,
    };
    let unassignedCount = 0;

    for (const c of complaintsList) {
      if (byStatus[c.status] !== undefined) byStatus[c.status] += 1;
      if (byUrgency[c.urgency] !== undefined) byUrgency[c.urgency] += 1;
      if (byCategory[c.category] !== undefined) byCategory[c.category] += 1;
      if (!c.assignedOfficer || !c.assignedOfficer.trim()) unassignedCount += 1;
    }

    const total = complaintsList.length;
    const openCount = total - byStatus.Selesai;
    const priorityOpenCount = complaintsList.filter(
      (c) => c.status !== 'Selesai' && (c.urgency === 'Mendesak' || c.urgency === 'Tinggi')
    ).length;
    const resolutionRate = total > 0 ? Math.round((byStatus.Selesai / total) * 100) : 0;

    return {
      total,
      openCount,
      priorityOpenCount,
      unassignedCount,
      resolutionRate,
      byStatus,
      byUrgency,
      byCategory,
    };
  }, [complaintsList]);

  const activeCmpAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (cmpFilterCategory !== 'Semua') count += 1;
    if (cmpFilterUrgency !== 'Semua') count += 1;
    if (cmpFilterDept !== 'Semua') count += 1;
    if (cmpFilterOfficer !== 'Semua') count += 1;
    if (cmpDateFrom) count += 1;
    if (cmpDateTo) count += 1;
    return count;
  }, [
    cmpDateFrom,
    cmpDateTo,
    cmpFilterCategory,
    cmpFilterDept,
    cmpFilterOfficer,
    cmpFilterUrgency,
  ]);

  const hasActiveCmpFilters =
    cmpSearch.trim() !== '' ||
    cmpFilterStatus !== 'Semua' ||
    activeCmpAdvancedFilterCount > 0;

  const resetComplaintFilters = () => {
    setCmpSearch('');
    setCmpFilterStatus('Semua');
    setCmpFilterCategory('Semua');
    setCmpFilterUrgency('Semua');
    setCmpFilterDept('Semua');
    setCmpFilterOfficer('Semua');
    setCmpDateFrom('');
    setCmpDateTo('');
  };

  const filteredComplaints = useMemo(() => {
    const q = cmpSearch.trim().toLowerCase();
    const list = complaintsList.filter((cmp) => {
      if (cmpFilterStatus !== 'Semua' && cmp.status !== cmpFilterStatus) return false;
      if (cmpFilterCategory !== 'Semua' && cmp.category !== cmpFilterCategory) return false;
      if (cmpFilterUrgency !== 'Semua' && cmp.urgency !== cmpFilterUrgency) return false;
      if (cmpFilterDept !== 'Semua' && cmp.departmentName !== cmpFilterDept) return false;
      if (cmpFilterOfficer === '__unassigned__') {
        if (cmp.assignedOfficer && cmp.assignedOfficer.trim()) return false;
      } else if (cmpFilterOfficer !== 'Semua') {
        if ((cmp.assignedOfficer || '').trim() !== cmpFilterOfficer) return false;
      }
      if (cmpDateFrom && (cmp.createdAt || '') < cmpDateFrom) return false;
      if (cmpDateTo && (cmp.createdAt || '') > cmpDateTo) return false;
      if (q) {
        const hit =
          cmp.ticketNumber.toLowerCase().includes(q) ||
          cmp.subject.toLowerCase().includes(q) ||
          cmp.chronology.toLowerCase().includes(q) ||
          cmp.authorName.toLowerCase().includes(q) ||
          cmp.departmentName.toLowerCase().includes(q) ||
          cmp.category.toLowerCase().includes(q) ||
          (cmp.assignedOfficer || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (cmpSortBy === 'newest') {
        return (b.createdAt || '').localeCompare(a.createdAt || '') || b.ticketNumber.localeCompare(a.ticketNumber);
      }
      if (cmpSortBy === 'oldest') {
        return (a.createdAt || '').localeCompare(b.createdAt || '') || a.ticketNumber.localeCompare(b.ticketNumber);
      }
      if (cmpSortBy === 'urgency') {
        const aDone = a.status === 'Selesai' ? 1 : 0;
        const bDone = b.status === 'Selesai' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        const urgDiff = COMPLAINT_URGENCY_ORDER[a.urgency] - COMPLAINT_URGENCY_ORDER[b.urgency];
        if (urgDiff !== 0) return urgDiff;
        const stDiff = COMPLAINT_STATUS_ORDER[a.status] - COMPLAINT_STATUS_ORDER[b.status];
        if (stDiff !== 0) return stDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      if (cmpSortBy === 'status') {
        const stDiff = COMPLAINT_STATUS_ORDER[a.status] - COMPLAINT_STATUS_ORDER[b.status];
        if (stDiff !== 0) return stDiff;
        return COMPLAINT_URGENCY_ORDER[a.urgency] - COMPLAINT_URGENCY_ORDER[b.urgency];
      }
      if (cmpSortBy === 'department') {
        return (
          a.departmentName.localeCompare(b.departmentName, 'id') ||
          COMPLAINT_URGENCY_ORDER[a.urgency] - COMPLAINT_URGENCY_ORDER[b.urgency]
        );
      }
      return a.ticketNumber.localeCompare(b.ticketNumber);
    });
  }, [
    cmpDateFrom,
    cmpDateTo,
    cmpFilterCategory,
    cmpFilterDept,
    cmpFilterOfficer,
    cmpFilterStatus,
    cmpFilterUrgency,
    cmpSearch,
    cmpSortBy,
    complaintsList,
  ]);

  const groupedComplaints = useMemo(() => {
    if (cmpGroupBy === 'none') {
      return [{ key: 'all', label: 'Semua Tiket Pengaduan', items: filteredComplaints }];
    }
    const groups = new Map<string, Complaint[]>();
    for (const cmp of filteredComplaints) {
      const groupKey =
        cmpGroupBy === 'status'
          ? cmp.status
          : cmpGroupBy === 'category'
            ? cmp.category
            : cmpGroupBy === 'department'
              ? cmp.departmentName || 'Umum'
              : cmp.urgency;
      const arr = groups.get(groupKey) || [];
      arr.push(cmp);
      groups.set(groupKey, arr);
    }

    const entries = Array.from(groups.entries());
    if (cmpGroupBy === 'status') {
      entries.sort(
        (a, b) =>
          (COMPLAINT_STATUS_ORDER[a[0] as Complaint['status']] || 99) -
          (COMPLAINT_STATUS_ORDER[b[0] as Complaint['status']] || 99)
      );
    } else if (cmpGroupBy === 'urgency') {
      entries.sort(
        (a, b) =>
          (COMPLAINT_URGENCY_ORDER[a[0] as Complaint['urgency']] || 99) -
          (COMPLAINT_URGENCY_ORDER[b[0] as Complaint['urgency']] || 99)
      );
    } else {
      entries.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'id'));
    }
    return entries.map(([label, items]) => ({ key: label, label, items }));
  }, [cmpGroupBy, filteredComplaints]);

  const consultationDeptOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of consultationsList) {
      const name = c.departmentName || 'Umum';
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'id'));
  }, [consultationsList]);

  const filteredConsultations = useMemo(() => {
    const q = conSearch.trim().toLowerCase();
    const list = consultationsList.filter((con) => {
      if (conFilterStatus !== 'Semua' && con.status !== conFilterStatus) return false;
      if (conFilterDept !== 'Semua' && con.departmentName !== conFilterDept) return false;
      if (q) {
        const hit =
          con.topic.toLowerCase().includes(q) ||
          con.memberName.toLowerCase().includes(q) ||
          con.departmentName.toLowerCase().includes(q) ||
          con.messages.some((m) => m.text.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
    const order: Record<Consultation['status'], number> = {
      'Menunggu Balasan': 1,
      Aktif: 2,
      Ditutup: 3,
    };
    return [...list].sort((a, b) => {
      if (conSortBy === 'priority') {
        const stDiff = order[a.status] - order[b.status];
        if (stDiff !== 0) return stDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      if (conSortBy === 'newest') {
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }, [conFilterDept, conFilterStatus, conSearch, conSortBy, consultationsList]);

  const aspirationDeptOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const asp of aspirationsList) {
      const name = asp.departmentName || 'Umum';
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'));
  }, [aspirationsList]);

  const aspirationStats = useMemo(() => {
    const byStatus: Record<Aspiration['status'], number> = {
      Baru: 0,
      Ditinjau: 0,
      Diakomodasi: 0,
    };
    const byPriority: Record<AspirationPriority, number> = {
      Tinggi: 0,
      Normal: 0,
      Rendah: 0,
    };
    let anonymousCount = 0;
    let unrepliedCount = 0;
    const deptSet = new Set<string>();

    for (const asp of aspirationsList) {
      if (byStatus[asp.status] !== undefined) byStatus[asp.status] += 1;
      const prio = asp.priority || 'Normal';
      byPriority[prio] += 1;
      if (asp.isAnonymous) anonymousCount += 1;
      if (!asp.officialResponse || !asp.officialResponse.trim()) unrepliedCount += 1;
      if (asp.departmentName) deptSet.add(asp.departmentName);
    }

    const total = aspirationsList.length;
    const accommodationRate = total > 0 ? Math.round((byStatus.Diakomodasi / total) * 100) : 0;

    return {
      total,
      byStatus,
      byPriority,
      anonymousCount,
      unrepliedCount,
      deptCount: deptSet.size,
      accommodationRate,
    };
  }, [aspirationsList]);

  const activeAspAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (aspFilterDept !== 'Semua') count += 1;
    if (aspFilterCategory !== 'Semua') count += 1;
    if (aspFilterPriority !== 'Semua') count += 1;
    if (aspFilterIdentity !== 'Semua') count += 1;
    if (aspFilterReply !== 'Semua') count += 1;
    if (aspDateFrom) count += 1;
    if (aspDateTo) count += 1;
    return count;
  }, [
    aspDateFrom,
    aspDateTo,
    aspFilterCategory,
    aspFilterDept,
    aspFilterIdentity,
    aspFilterPriority,
    aspFilterReply,
  ]);

  const hasActiveAspFilters =
    aspSearch.trim() !== '' ||
    aspFilterStatus !== 'Semua' ||
    activeAspAdvancedFilterCount > 0;

  const resetAspirationFilters = () => {
    setAspSearch('');
    setAspFilterStatus('Semua');
    setAspFilterDept('Semua');
    setAspFilterCategory('Semua');
    setAspFilterPriority('Semua');
    setAspFilterIdentity('Semua');
    setAspFilterReply('Semua');
    setAspDateFrom('');
    setAspDateTo('');
  };

  const filteredAspirations = useMemo(() => {
    const q = aspSearch.trim().toLowerCase();
    const list = aspirationsList.filter((asp) => {
      if (aspFilterStatus !== 'Semua' && asp.status !== aspFilterStatus) return false;
      if (aspFilterDept !== 'Semua' && asp.departmentName !== aspFilterDept) return false;
      if (aspFilterCategory === '__uncategorized__') {
        if (asp.category) return false;
      } else if (aspFilterCategory !== 'Semua') {
        if (asp.category !== aspFilterCategory) return false;
      }
      if (aspFilterPriority !== 'Semua') {
        if ((asp.priority || 'Normal') !== aspFilterPriority) return false;
      }
      if (aspFilterIdentity === 'anonim' && !asp.isAnonymous) return false;
      if (aspFilterIdentity === 'terbuka' && asp.isAnonymous) return false;
      const hasReply = Boolean(asp.officialResponse && asp.officialResponse.trim());
      if (aspFilterReply === 'belum' && hasReply) return false;
      if (aspFilterReply === 'sudah' && !hasReply) return false;
      if (aspDateFrom && (asp.createdAt || '') < aspDateFrom) return false;
      if (aspDateTo && (asp.createdAt || '') > aspDateTo) return false;
      if (q) {
        const hit =
          asp.id.toLowerCase().includes(q) ||
          asp.title.toLowerCase().includes(q) ||
          asp.content.toLowerCase().includes(q) ||
          asp.departmentName.toLowerCase().includes(q) ||
          (asp.category || '').toLowerCase().includes(q) ||
          (asp.assignedOfficer || '').toLowerCase().includes(q) ||
          (asp.targetSchedule || '').toLowerCase().includes(q) ||
          (asp.officialResponse || '').toLowerCase().includes(q) ||
          (!asp.isAnonymous && asp.authorName.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (aspSortBy === 'newest') {
        return (b.createdAt || '').localeCompare(a.createdAt || '') || b.id.localeCompare(a.id);
      }
      if (aspSortBy === 'oldest') {
        return (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id);
      }
      if (aspSortBy === 'status') {
        const stDiff = ASPIRATION_STATUS_ORDER[a.status] - ASPIRATION_STATUS_ORDER[b.status];
        if (stDiff !== 0) return stDiff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      if (aspSortBy === 'department') {
        return (
          a.departmentName.localeCompare(b.departmentName, 'id') ||
          ASPIRATION_STATUS_ORDER[a.status] - ASPIRATION_STATUS_ORDER[b.status]
        );
      }
      // priority: active status first, then priority Tinggi -> Normal -> Rendah, then newest
      const aDone = a.status === 'Diakomodasi' ? 1 : 0;
      const bDone = b.status === 'Diakomodasi' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const prioDiff =
        ASPIRATION_PRIORITY_ORDER[a.priority || 'Normal'] -
        ASPIRATION_PRIORITY_ORDER[b.priority || 'Normal'];
      if (prioDiff !== 0) return prioDiff;
      const stDiff = ASPIRATION_STATUS_ORDER[a.status] - ASPIRATION_STATUS_ORDER[b.status];
      if (stDiff !== 0) return stDiff;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [
    aspDateFrom,
    aspDateTo,
    aspFilterCategory,
    aspFilterDept,
    aspFilterIdentity,
    aspFilterPriority,
    aspFilterReply,
    aspFilterStatus,
    aspSearch,
    aspSortBy,
    aspirationsList,
  ]);

  const groupedAspirations = useMemo(() => {
    if (aspGroupBy === 'none') {
      return [{ key: 'all', label: 'Semua Aspirasi Departemen', items: filteredAspirations }];
    }
    const groups = new Map<string, Aspiration[]>();
    for (const asp of filteredAspirations) {
      const groupKey =
        aspGroupBy === 'status'
          ? asp.status
          : aspGroupBy === 'department'
            ? asp.departmentName || 'Umum'
            : aspGroupBy === 'category'
              ? asp.category || 'Belum Dikategorikan'
              : asp.priority || 'Normal';
      const arr = groups.get(groupKey) || [];
      arr.push(asp);
      groups.set(groupKey, arr);
    }

    const entries = Array.from(groups.entries());
    if (aspGroupBy === 'status') {
      entries.sort(
        (a, b) =>
          (ASPIRATION_STATUS_ORDER[a[0] as Aspiration['status']] || 99) -
          (ASPIRATION_STATUS_ORDER[b[0] as Aspiration['status']] || 99)
      );
    } else if (aspGroupBy === 'priority') {
      entries.sort(
        (a, b) =>
          (ASPIRATION_PRIORITY_ORDER[a[0] as AspirationPriority] || 99) -
          (ASPIRATION_PRIORITY_ORDER[b[0] as AspirationPriority] || 99)
      );
    } else {
      entries.sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'id'));
    }
    return entries.map(([label, items]) => ({ key: label, label, items }));
  }, [aspGroupBy, filteredAspirations]);

  const handleExportAspirationsCsv = () => {
    const headers = [
      'ID Aspirasi',
      'Tanggal Pengajuan',
      'Departemen',
      'Pengirim',
      'Mode Identitas',
      'Judul Aspirasi',
      'Uraian Aspirasi',
      'Kategori',
      'Prioritas',
      'Status Tindak Lanjut',
      'PIC Pengurus',
      'Target Forum / Jadwal',
      'Tanggapan Resmi',
      'Terakhir Ditanggapi Oleh',
      'Tanggal Tanggapan',
    ];
    const rows = filteredAspirations.map((a) => [
      a.id.toUpperCase(),
      a.createdAt,
      a.departmentName,
      a.isAnonymous ? 'Anonim' : a.authorName,
      a.isAnonymous ? 'Anonim' : 'Identitas Terbuka',
      a.title,
      a.content,
      a.category || 'Belum Dikategorikan',
      a.priority || 'Normal',
      a.status,
      a.assignedOfficer || 'Belum Ditugaskan',
      a.targetSchedule || '-',
      a.officialResponse || '-',
      a.respondedBy || '-',
      a.respondedAt || '-',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => csvEscapeCell(cell)).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aspirasi-departemen-spm-${todayJakartaIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNoticeMsg(`Berhasil mengekspor ${filteredAspirations.length} aspirasi ke CSV.`);
  };

  const accommodatedMonths = useMemo(
    () => getAccommodatedAspirationMonths(aspirationsList),
    [aspirationsList]
  );

  const effectiveAspReportMonth =
    aspReportMonth !== 'Semua' && !accommodatedMonths.includes(aspReportMonth)
      ? 'Semua'
      : aspReportMonth;

  const accommodatedItems = useMemo(
    () => filterAccommodatedAspirations(aspirationsList, effectiveAspReportMonth),
    [aspirationsList, effectiveAspReportMonth]
  );

  const handleDownloadAccommodatedCsv = () => {
    setErrorMsg('');
    setNoticeMsg('');
    const count = downloadAccommodatedAspirationsCsv({
      aspirations: aspirationsList,
      allAspirationsCount: aspirationsList.length,
      settings: data.settings,
      monthFilter: effectiveAspReportMonth,
    });
    if (count === 0) {
      setErrorMsg('Belum ada aspirasi berstatus Diakomodasi untuk periode yang dipilih.');
      return;
    }
    const periodInfo =
      effectiveAspReportMonth === 'Semua'
        ? 'semua periode'
        : `bulan ${formatYearMonthLabel(effectiveAspReportMonth)}`;
    setNoticeMsg(
      `Berhasil mengunduh lampiran CSV berisi ${count} aspirasi yang telah Diakomodasi (${periodInfo}).`
    );
  };

  const handleDownloadAccommodatedPdf = async () => {
    setErrorMsg('');
    setNoticeMsg('');
    setAspPdfBusy(true);
    try {
      const count = await downloadAccommodatedAspirationsPdf({
        aspirations: aspirationsList,
        allAspirationsCount: aspirationsList.length,
        settings: data.settings,
        monthFilter: effectiveAspReportMonth,
      });
      if (count === 0) {
        setErrorMsg('Belum ada aspirasi berstatus Diakomodasi untuk periode yang dipilih.');
        return;
      }
      const periodInfo =
        effectiveAspReportMonth === 'Semua'
          ? 'semua periode'
          : `bulan ${formatYearMonthLabel(effectiveAspReportMonth)}`;
      setNoticeMsg(
        `Berhasil mengunduh lampiran PDF berisi ${count} aspirasi yang telah Diakomodasi (${periodInfo}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat file PDF ringkasan aspirasi.'
      );
    } finally {
      setAspPdfBusy(false);
    }
  };

  const getAspStatusBadgeClass = (status: Aspiration['status']) => {
    switch (status) {
      case 'Baru':
        return 'border-amber-200 bg-amber-50 text-amber-800';
      case 'Ditinjau':
        return 'border-sky-200 bg-sky-50 text-sky-800';
      case 'Diakomodasi':
        return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    }
  };

  const getAspPriorityBadgeClass = (priority: AspirationPriority) => {
    switch (priority) {
      case 'Tinggi':
        return 'border-red-200 bg-red-50 text-red-700';
      case 'Normal':
        return 'border-slate-200 bg-slate-100 text-slate-700';
      case 'Rendah':
        return 'border-slate-200 bg-white text-slate-500';
    }
  };

  const renderAspirationCard = (asp: Aspiration) => {
    const draftStatus = (aspStatus[asp.id] || asp.status) as Aspiration['status'];
    const draftCategory = aspCategory[asp.id] ?? asp.category ?? '';
    const draftPriority = (aspPriority[asp.id] || asp.priority || 'Normal') as AspirationPriority;
    const draftOfficer = aspOfficer[asp.id] ?? asp.assignedOfficer ?? '';
    const draftSchedule = aspSchedule[asp.id] ?? asp.targetSchedule ?? '';
    const draftReply = aspReply[asp.id] ?? asp.officialResponse ?? '';

    const isDirty =
      (aspStatus[asp.id] !== undefined && aspStatus[asp.id] !== asp.status) ||
      (aspCategory[asp.id] !== undefined && aspCategory[asp.id] !== (asp.category ?? '')) ||
      (aspPriority[asp.id] !== undefined && aspPriority[asp.id] !== (asp.priority || 'Normal')) ||
      (aspOfficer[asp.id] !== undefined && aspOfficer[asp.id] !== (asp.assignedOfficer ?? '')) ||
      (aspSchedule[asp.id] !== undefined && aspSchedule[asp.id] !== (asp.targetSchedule ?? '')) ||
      (aspReply[asp.id] !== undefined && aspReply[asp.id] !== (asp.officialResponse ?? ''));

    const currentPriority = asp.priority || 'Normal';

    return (
      <div
        key={asp.id}
        className={`rounded-xl border bg-white p-5 sm:p-6 space-y-4 ${
          currentPriority === 'Tinggi' && asp.status !== 'Diakomodasi'
            ? 'border-orange-200'
            : 'border-slate-200'
        }`}
      >
        {/* Header Metadata Detail */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-900">
              {asp.id.toUpperCase()}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getAspStatusBadgeClass(
                asp.status
              )}`}
            >
              {asp.status}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getAspPriorityBadgeClass(
                currentPriority
              )}`}
            >
              Prioritas: {currentPriority}
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {asp.category || 'Belum Dikategorikan'}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                asp.isAnonymous
                  ? 'border-slate-200 bg-slate-100 text-slate-600'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-800'
              }`}
            >
              {asp.isAnonymous ? 'Anonim' : 'Identitas Terbuka'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-900">{asp.departmentName}</span>
            <span>·</span>
            <span className="font-medium text-slate-700">
              {asp.isAnonymous ? 'Anggota Anonim' : asp.authorName}
            </span>
            <span>·</span>
            <span className="font-mono">{asp.createdAt}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
              {getTicketAgeLabel(asp.createdAt)}
            </span>

            {confirmDeleteAspId === asp.id ? (
              <div className="inline-flex items-center gap-1.5 ml-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeleteAspiration(asp.id)}
                  className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  Yakin Hapus
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAspId(null)}
                  className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteAspId(asp.id)}
                title="Hapus Aspirasi"
                className="ml-1 rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Isi Aspirasi & Riwayat Tindak Lanjut */}
        <div className="space-y-2.5">
          <h2 className="text-base font-bold text-slate-900">{asp.title}</h2>
          <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">{asp.content}</p>

          {(asp.assignedOfficer || asp.targetSchedule || asp.officialResponse || asp.respondedBy) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                <span>
                  PIC Pengurus:{' '}
                  <strong className="text-slate-900">
                    {asp.assignedOfficer || 'Belum ditugaskan'}
                  </strong>
                </span>
                {asp.targetSchedule && (
                  <span>
                    Target Forum/Jadwal:{' '}
                    <strong className="text-blue-900">{asp.targetSchedule}</strong>
                  </span>
                )}
                {asp.respondedBy && (
                  <span className="text-slate-500">
                    Terakhir diperbarui oleh <strong className="text-slate-700">{asp.respondedBy}</strong>
                    {asp.respondedAt ? ` (${asp.respondedAt})` : ''}
                  </span>
                )}
              </div>
              {asp.officialResponse && (
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Tanggapan Resmi: </span>
                  {asp.officialResponse}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Form Manajemen Tindak Lanjut Detail */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Status Tindak Lanjut
              </label>
              <select
                value={draftStatus}
                onChange={(e) => setAspStatus({ ...aspStatus, [asp.id]: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-blue-900 focus:outline-hidden"
              >
                {ASPIRATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Topik / Kategori
              </label>
              <select
                value={draftCategory}
                onChange={(e) => setAspCategory({ ...aspCategory, [asp.id]: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-blue-900 focus:outline-hidden"
              >
                <option value="">-- Pilih Topik --</option>
                {ASPIRATION_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">Prioritas</label>
              <select
                value={draftPriority}
                onChange={(e) => setAspPriority({ ...aspPriority, [asp.id]: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-blue-900 focus:outline-hidden"
              >
                {ASPIRATION_PRIORITIES.map((prio) => (
                  <option key={prio} value={prio}>
                    {prio}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                PIC Pengurus / Bidang
              </label>
              <input
                type="text"
                list="spm-aspiration-officers"
                value={draftOfficer}
                onChange={(e) => setAspOfficer({ ...aspOfficer, [asp.id]: e.target.value })}
                placeholder="Pilih / ketik pengurus penanggung jawab..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Target Forum / Jadwal Pembahasan
              </label>
              <input
                type="text"
                value={draftSchedule}
                onChange={(e) => setAspSchedule({ ...aspSchedule, [asp.id]: e.target.value })}
                placeholder="Mis. Rapat Bipartit 20 Nov / Evaluasi Q4"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tanggapan Resmi Pengurus SPM
              </label>
              <textarea
                rows={2}
                value={draftReply}
                onChange={(e) => setAspReply({ ...aspReply, [asp.id]: e.target.value })}
                placeholder="Tulis hasil kajian, rencana tindak lanjut, atau kesepakatan resmi organisasi..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2 flex flex-col justify-end gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveAspiration(asp)}
                className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                  isDirty ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-blue-900 hover:bg-blue-950'
                }`}
              >
                {isDirty ? 'Simpan Perubahan' : 'Perbarui'}
              </button>
              {isDirty && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => clearAspirationDraft(asp.id)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batalkan Draf
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (mode === 'aspirasi') {
    return (
      <div className="space-y-6">
        <datalist id="spm-aspiration-officers">
          {officerSuggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        {/* Header & Ekspor */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Manajemen Aspirasi Departemen</h1>
            <p className="text-sm text-slate-500">
              Kelompokkan, sortir, prioritaskan, tugaskan PIC, dan berikan tanggapan resmi atas masukan dari seluruh departemen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {accommodatedMonths.length > 0 && (
              <select
                aria-label="Filter bulan lampiran aspirasi diakomodasi"
                value={effectiveAspReportMonth}
                onChange={(e) => setAspReportMonth(e.target.value)}
                className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-2 text-xs font-medium text-emerald-900 focus:border-emerald-600 focus:outline-none"
              >
                <option value="Semua">Semua Bulan ({aspirationStats.byStatus.Diakomodasi})</option>
                {accommodatedMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatYearMonthLabel(ym)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={accommodatedItems.length === 0 || aspPdfBusy}
              onClick={handleDownloadAccommodatedPdf}
              title="Unduh ringkasan aspirasi Diakomodasi dalam format PDF untuk lampiran laporan bulanan pengurus"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              {aspPdfBusy
                ? 'Membuat PDF...'
                : `Lampiran Diakomodasi PDF (${accommodatedItems.length})`}
            </button>
            <button
              type="button"
              disabled={accommodatedItems.length === 0}
              onClick={handleDownloadAccommodatedCsv}
              title="Unduh ringkasan aspirasi Diakomodasi dalam format CSV untuk lampiran laporan bulanan pengurus"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Lampiran Diakomodasi CSV ({accommodatedItems.length})
            </button>
            <button
              type="button"
              disabled={filteredAspirations.length === 0}
              onClick={handleExportAspirationsCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor Semua CSV ({filteredAspirations.length})
            </button>
          </div>
        </div>

        {/* 4 Kartu Statistik Interaktif */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={resetAspirationFilters}
            className={`rounded-xl border p-4 text-left transition-colors ${
              !hasActiveAspFilters
                ? 'border-blue-900 bg-blue-50/40'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-slate-500">Total Aspirasi Masuk</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {aspirationStats.total}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {aspirationStats.deptCount} departemen · {aspirationStats.anonymousCount} anonim
            </p>
          </button>

          <button
            type="button"
            onClick={() => setAspFilterStatus((prev) => (prev === 'Baru' ? 'Semua' : 'Baru'))}
            className={`rounded-xl border p-4 text-left transition-colors ${
              aspFilterStatus === 'Baru'
                ? 'border-amber-600 bg-amber-50/60'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-amber-700">Aspirasi Baru</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {aspirationStats.byStatus.Baru}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {aspirationStats.unrepliedCount} belum ada tanggapan resmi
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setAspFilterStatus((prev) => (prev === 'Ditinjau' ? 'Semua' : 'Ditinjau'))
            }
            className={`rounded-xl border p-4 text-left transition-colors ${
              aspFilterStatus === 'Ditinjau'
                ? 'border-sky-600 bg-sky-50/60'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="flex items-center gap-1 text-xs font-medium text-sky-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              Sedang Ditinjau
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {aspirationStats.byStatus.Ditinjau}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {aspirationStats.byPriority.Tinggi} berprioritas tinggi
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setAspFilterStatus((prev) => (prev === 'Diakomodasi' ? 'Semua' : 'Diakomodasi'))
            }
            className={`rounded-xl border p-4 text-left transition-colors ${
              aspFilterStatus === 'Diakomodasi'
                ? 'border-emerald-600 bg-emerald-50/60'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Sudah Diakomodasi
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {aspirationStats.accommodationRate}%
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {aspirationStats.byStatus.Diakomodasi} dari {aspirationStats.total} aspirasi
            </p>
          </button>
        </div>

        {noticeMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {noticeMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Toolbar Pencarian, Pemisahan, Sortir & Filter Detail */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={aspSearch}
                onChange={(e) => setAspSearch(e.target.value)}
                placeholder="Cari kode, judul aspirasi, isi, departemen, pengirim, PIC, atau tanggapan..."
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={aspSortBy}
                onChange={(e) =>
                  setAspSortBy(
                    e.target.value as 'priority' | 'newest' | 'oldest' | 'status' | 'department'
                  )
                }
                aria-label="Urutkan aspirasi"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="priority">Sortir: Prioritas &amp; Belum Selesai</option>
                <option value="newest">Sortir: Pengajuan Terbaru</option>
                <option value="oldest">Sortir: Pengajuan Terlama</option>
                <option value="status">Sortir: Tahap Status</option>
                <option value="department">Sortir: Departemen A–Z</option>
              </select>

              <div className="relative flex items-center">
                <Layers className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={aspGroupBy}
                  onChange={(e) =>
                    setAspGroupBy(
                      e.target.value as 'none' | 'status' | 'department' | 'category' | 'priority'
                    )
                  }
                  aria-label="Pisahkan atau kelompokkan aspirasi"
                  className="rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs font-medium text-slate-700 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="none">Pisahkan: Gabung Semua</option>
                  <option value="status">Pisahkan per Status</option>
                  <option value="department">Pisahkan per Departemen</option>
                  <option value="category">Pisahkan per Topik</option>
                  <option value="priority">Pisahkan per Prioritas</option>
                </select>
              </div>

              <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setAspViewMode('cards')}
                  title="Tampilan Kartu Detail"
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                    aspViewMode === 'cards'
                      ? 'bg-white text-blue-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Kartu
                </button>
                <button
                  type="button"
                  onClick={() => setAspViewMode('table')}
                  title="Tampilan Tabel Ringkas"
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                    aspViewMode === 'table'
                      ? 'bg-white text-blue-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  Tabel
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowAspAdvancedFilters((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  showAspAdvancedFilters || activeAspAdvancedFilterCount > 0
                    ? 'border-blue-900 bg-blue-50 text-blue-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
                Filter Detail
                {activeAspAdvancedFilterCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-blue-900 px-1 text-[10px] font-bold text-white">
                    {activeAspAdvancedFilterCount}
                  </span>
                )}
                {showAspAdvancedFilters ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Strip Status Cepat */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            <span className="mr-1 text-[11px] font-semibold text-slate-500">Status:</span>
            {(
              [
                { value: 'Semua', label: 'Semua', count: aspirationStats.total },
                { value: 'Baru', label: 'Baru', count: aspirationStats.byStatus.Baru },
                { value: 'Ditinjau', label: 'Ditinjau', count: aspirationStats.byStatus.Ditinjau },
                {
                  value: 'Diakomodasi',
                  label: 'Diakomodasi',
                  count: aspirationStats.byStatus.Diakomodasi,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setAspFilterStatus(item.value)}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  aspFilterStatus === item.value
                    ? 'border-blue-900 bg-blue-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.label} ({item.count})
              </button>
            ))}

            <span className="ml-auto font-mono text-xs text-slate-500 tabular-nums">
              Menampilkan {filteredAspirations.length}/{aspirationStats.total}
            </span>

            {hasActiveAspFilters && (
              <button
                type="button"
                onClick={resetAspirationFilters}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Filter
              </button>
            )}
          </div>

          {/* Filter Lanjutan Multi-Kriteria */}
          {showAspAdvancedFilters && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2 lg:grid-cols-7">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Building2 className="h-3 w-3 text-slate-400" />
                  Departemen
                </label>
                <select
                  value={aspFilterDept}
                  onChange={(e) => setAspFilterDept(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="Semua">Semua Departemen</option>
                  {aspirationDeptOptions.map(([deptName, count]) => (
                    <option key={deptName} value={deptName}>
                      {deptName} ({count})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Tag className="h-3 w-3 text-slate-400" />
                  Topik Aspirasi
                </label>
                <select
                  value={aspFilterCategory}
                  onChange={(e) =>
                    setAspFilterCategory(
                      e.target.value as 'Semua' | AspirationCategory | '__uncategorized__'
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="Semua">Semua Topik</option>
                  <option value="__uncategorized__">Belum Dikategorikan</option>
                  {ASPIRATION_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <AlertTriangle className="h-3 w-3 text-slate-400" />
                  Prioritas
                </label>
                <select
                  value={aspFilterPriority}
                  onChange={(e) =>
                    setAspFilterPriority(e.target.value as 'Semua' | AspirationPriority)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="Semua">Semua Prioritas</option>
                  {ASPIRATION_PRIORITIES.map((prio) => (
                    <option key={prio} value={prio}>
                      {prio} ({aspirationStats.byPriority[prio]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <UserCheck className="h-3 w-3 text-slate-400" />
                  Identitas Pengirim
                </label>
                <select
                  value={aspFilterIdentity}
                  onChange={(e) =>
                    setAspFilterIdentity(e.target.value as 'Semua' | 'terbuka' | 'anonim')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="Semua">Semua Pengirim</option>
                  <option value="terbuka">Identitas Terbuka</option>
                  <option value="anonim">Anonim ({aspirationStats.anonymousCount})</option>
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <MessageSquare className="h-3 w-3 text-slate-400" />
                  Tanggapan Resmi
                </label>
                <select
                  value={aspFilterReply}
                  onChange={(e) =>
                    setAspFilterReply(e.target.value as 'Semua' | 'belum' | 'sudah')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="Semua">Semua</option>
                  <option value="belum">Belum Ditanggapi ({aspirationStats.unrepliedCount})</option>
                  <option value="sudah">Sudah Ditanggapi</option>
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Calendar className="h-3 w-3 text-slate-400" />
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  value={aspDateFrom}
                  onChange={(e) => setAspDateFrom(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Clock className="h-3 w-3 text-slate-400" />
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  value={aspDateTo}
                  onChange={(e) => setAspDateTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>
          )}
        </div>

        {/* Daftar / Grup Aspirasi */}
        <div className="space-y-4">
          {filteredAspirations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <p className="text-xs font-medium text-slate-600">
                Tidak ada aspirasi yang sesuai dengan kriteria pemisahan/filter saat ini.
              </p>
              {hasActiveAspFilters && (
                <button
                  type="button"
                  onClick={resetAspirationFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Tampilkan Semua Aspirasi
                </button>
              )}
            </div>
          ) : (
            groupedAspirations.map((group) => (
              <div key={group.key} className="space-y-3">
                {aspGroupBy !== 'none' && (
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-100/80 px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-blue-900" />
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                        {group.label}
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-600">
                      {group.items.length} aspirasi
                    </span>
                  </div>
                )}

                {aspViewMode === 'cards' ? (
                  <div className="space-y-4">{group.items.map(renderAspirationCard)}</div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Kode &amp; Tanggal</th>
                          <th className="px-4 py-3">Departemen &amp; Pengirim</th>
                          <th className="px-4 py-3">Topik &amp; Prioritas</th>
                          <th className="px-4 py-3">Judul Aspirasi</th>
                          <th className="px-4 py-3">PIC &amp; Jadwal</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.items.map((asp) => {
                          const isExpanded = expandedAspirationId === asp.id;
                          const prio = asp.priority || 'Normal';
                          return (
                            <React.Fragment key={asp.id}>
                              <tr className={isExpanded ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <p className="font-mono font-bold text-blue-900">
                                    {asp.id.toUpperCase()}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate-500">
                                    {asp.createdAt}
                                  </p>
                                </td>
                                <td className="px-4 py-3">
                                  <p className="font-semibold text-slate-900">
                                    {asp.departmentName}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {asp.isAnonymous ? 'Anonim' : asp.authorName}
                                  </p>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap space-y-1">
                                  <p className="font-medium text-slate-800">
                                    {asp.category || 'Belum Dikategorikan'}
                                  </p>
                                  <span
                                    className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${getAspPriorityBadgeClass(
                                      prio
                                    )}`}
                                  >
                                    {prio}
                                  </span>
                                </td>
                                <td className="px-4 py-3 max-w-xs">
                                  <p className="font-semibold text-slate-900 line-clamp-1">
                                    {asp.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 line-clamp-1">
                                    {asp.officialResponse || asp.content}
                                  </p>
                                </td>
                                <td className="px-4 py-3">
                                  <p className="font-medium text-slate-800">
                                    {asp.assignedOfficer || 'Belum ditugaskan'}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {asp.targetSchedule || '-'}
                                  </p>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span
                                    className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getAspStatusBadgeClass(
                                      asp.status
                                    )}`}
                                  >
                                    {asp.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedAspirationId((prev) =>
                                        prev === asp.id ? null : asp.id
                                      )
                                    }
                                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-50"
                                  >
                                    {isExpanded ? 'Tutup' : 'Kelola Detail'}
                                  </button>
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr>
                                  <td colSpan={7} className="bg-slate-50/70 p-4">
                                    {renderAspirationCard(asp)}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  const handleExportComplaintsCsv = () => {
    const headers = [
      'No Tiket',
      'Tanggal Pengajuan',
      'Pelapor',
      'Departemen',
      'Kategori Kasus',
      'Urgensi',
      'Subjek',
      'Kronologi',
      'Status Penanganan',
      'Pengurus Pendamping',
      'Catatan Penyelesaian',
    ];
    const rows = filteredComplaints.map((c) => [
      c.ticketNumber,
      c.createdAt,
      c.authorName,
      c.departmentName,
      c.category,
      c.urgency,
      c.subject,
      c.chronology,
      c.status,
      c.assignedOfficer || 'Belum Ditugaskan',
      c.resolutionNotes || '-',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => csvEscapeCell(cell)).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pengaduan-advokasi-spm-${todayJakartaIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNoticeMsg(`Berhasil mengekspor ${filteredComplaints.length} tiket pengaduan ke CSV.`);
  };

  const getStatusBadgeClass = (status: Complaint['status']) => {
    switch (status) {
      case 'Diajukan':
        return 'border-amber-200 bg-amber-50 text-amber-800';
      case 'Verifikasi':
        return 'border-sky-200 bg-sky-50 text-sky-800';
      case 'Mediasi Bipartit':
        return 'border-purple-200 bg-purple-50 text-purple-800';
      case 'Selesai':
        return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    }
  };

  const getUrgencyBadgeClass = (urgency: Complaint['urgency']) => {
    switch (urgency) {
      case 'Mendesak':
        return 'border-red-200 bg-red-50 text-red-700';
      case 'Tinggi':
        return 'border-orange-200 bg-orange-50 text-orange-800';
      case 'Normal':
        return 'border-slate-200 bg-slate-100 text-slate-700';
    }
  };

  const renderComplaintCard = (cmp: Complaint) => {
    const draftStatus = (cmpStatus[cmp.id] || cmp.status) as Complaint['status'];
    const draftOfficer = cmpOfficer[cmp.id] ?? cmp.assignedOfficer ?? '';
    const draftNotes = cmpNotes[cmp.id] ?? cmp.resolutionNotes ?? '';
    const isDirty =
      (cmpStatus[cmp.id] !== undefined && cmpStatus[cmp.id] !== cmp.status) ||
      (cmpOfficer[cmp.id] !== undefined && cmpOfficer[cmp.id] !== (cmp.assignedOfficer ?? '')) ||
      (cmpNotes[cmp.id] !== undefined && cmpNotes[cmp.id] !== (cmp.resolutionNotes ?? ''));

    return (
      <div
        key={cmp.id}
        className={`rounded-xl border bg-white p-5 sm:p-6 space-y-4 ${
          cmp.urgency === 'Mendesak' && cmp.status !== 'Selesai'
            ? 'border-red-200'
            : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-900">
              {cmp.ticketNumber}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                cmp.status
              )}`}
            >
              {cmp.status}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getUrgencyBadgeClass(
                cmp.urgency
              )}`}
            >
              Urgensi: {cmp.urgency}
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {cmp.category}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-800">{cmp.authorName}</span>
            <span>·</span>
            <span>{cmp.departmentName}</span>
            <span>·</span>
            <span className="font-mono">{cmp.createdAt}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
              {getTicketAgeLabel(cmp.createdAt)}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-slate-900">{cmp.subject}</h2>
          <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">
            {cmp.chronology}
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-500">
              Pendamping Advokasi:{' '}
              {cmp.assignedOfficer ? (
                <strong className="text-slate-900">{cmp.assignedOfficer}</strong>
              ) : (
                <strong className="text-amber-700">Belum ditugaskan</strong>
              )}
            </span>
            {cmp.resolutionNotes && (
              <span className="text-slate-500">
                · Catatan Terakhir:{' '}
                <span className="text-slate-700">{cmp.resolutionNotes}</span>
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Status Penanganan
            </label>
            <select
              value={draftStatus}
              onChange={(e) => setCmpStatus({ ...cmpStatus, [cmp.id]: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-blue-900 focus:outline-hidden"
            >
              {COMPLAINT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Pengurus Pendamping
            </label>
            <input
              type="text"
              list="spm-complaint-officers"
              value={draftOfficer}
              onChange={(e) => setCmpOfficer({ ...cmpOfficer, [cmp.id]: e.target.value })}
              placeholder="Pilih / ketik pengurus advokasi"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Catatan Penyelesaian &amp; Tindak Lanjut
            </label>
            <input
              type="text"
              value={draftNotes}
              onChange={(e) => setCmpNotes({ ...cmpNotes, [cmp.id]: e.target.value })}
              placeholder="Progres verifikasi, jadwal mediasi, atau hasil keputusan..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                handleSaveComplaint(cmp.id, cmp.status, cmp.assignedOfficer, cmp.resolutionNotes)
              }
              className={`w-full rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                isDirty ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-blue-900 hover:bg-blue-950'
              }`}
            >
              {isDirty ? 'Simpan Perubahan' : 'Perbarui'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <datalist id="spm-complaint-officers">
        {officerSuggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Header & Service Separation Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Pengaduan &amp; Kasus Advokasi</h1>
          <p className="text-sm text-slate-500">
            Pisahkan, filter, sortir, dan tangani kasus pengaduan serta antrian konsultasi anggota secara terperinci.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredComplaints.length === 0}
            onClick={handleExportComplaintsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV ({filteredComplaints.length})
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik Pengaduan Interaktif */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setAdvocacySection('pengaduan');
            resetComplaintFilters();
          }}
          className={`rounded-xl border p-4 text-left transition-colors ${
            !hasActiveCmpFilters
              ? 'border-blue-900 bg-blue-50/40'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Total Tiket Pengaduan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {complaintStats.total}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {complaintStats.openCount} aktif ditangani · {complaintStats.byStatus.Selesai} selesai
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAdvocacySection('pengaduan');
            setCmpFilterStatus((prev) => (prev === 'Diajukan' ? 'Semua' : 'Diajukan'));
          }}
          className={`rounded-xl border p-4 text-left transition-colors ${
            cmpFilterStatus === 'Diajukan'
              ? 'border-amber-600 bg-amber-50/60'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-amber-700">Tiket Baru (Diajukan)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {complaintStats.byStatus.Diajukan}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {complaintStats.unassignedCount} kasus belum ada pendamping
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAdvocacySection('pengaduan');
            setCmpFilterUrgency((prev) => (prev === 'Mendesak' ? 'Semua' : 'Mendesak'));
          }}
          className={`rounded-xl border p-4 text-left transition-colors ${
            cmpFilterUrgency === 'Mendesak'
              ? 'border-red-600 bg-red-50/60'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="flex items-center gap-1 text-xs font-medium text-red-700">
            <AlertTriangle className="h-3.5 w-3.5" />
            Prioritas Mendesak / Tinggi
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {complaintStats.priorityOpenCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {complaintStats.byUrgency.Mendesak} mendesak · {complaintStats.byUrgency.Tinggi} tinggi
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAdvocacySection('pengaduan');
            setCmpFilterStatus((prev) => (prev === 'Selesai' ? 'Semua' : 'Selesai'));
          }}
          className={`rounded-xl border p-4 text-left transition-colors ${
            cmpFilterStatus === 'Selesai'
              ? 'border-emerald-600 bg-emerald-50/60'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="flex items-center gap-1 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Tingkat Penyelesaian
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {complaintStats.resolutionRate}%
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {complaintStats.byStatus['Mediasi Bipartit']} mediasi · {complaintStats.byStatus.Selesai} selesai
          </p>
        </button>
      </div>

      {/* Pemisah Layanan Utama: Semua vs Tiket Pengaduan vs Konsultasi */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setAdvocacySection('semua')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              advocacySection === 'semua'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua Layanan ({complaintsList.length + consultationsList.length})
          </button>
          <button
            type="button"
            onClick={() => setAdvocacySection('pengaduan')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              advocacySection === 'pengaduan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-blue-900" />
            Tiket Pengaduan Advokasi ({complaintsList.length})
          </button>
          <button
            type="button"
            onClick={() => setAdvocacySection('konsultasi')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              advocacySection === 'konsultasi'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 text-blue-900" />
            Antrian Konsultasi ({consultationsList.length})
          </button>
          <button
            type="button"
            onClick={() => setAdvocacySection('riwayat')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              advocacySection === 'riwayat'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5 text-blue-900" />
            Riwayat Bipartit Tahunan ({(data.settings.bipartitYearlyHistory || []).length} Arsip)
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Siklus Tahun{' '}
          <strong className="font-mono text-slate-800">
            {data.settings.bipartitActiveYear || currentJakartaYear()}
          </strong>{' '}
          (reset ke 0 tiap 1 Jan) ·{' '}
          <strong className="font-mono text-slate-800">{filteredComplaints.length}</strong> pengaduan &amp;{' '}
          <strong className="font-mono text-slate-800">{filteredConsultations.length}</strong> konsultasi
        </p>
      </div>

      {advocacySection === 'riwayat' && (
        <BipartitHistoryPanel settings={data.settings} complaints={complaintsList} />
      )}

      {noticeMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {noticeMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* BAGIAN 1: TIKET PENGADUAN ADVOKASI */}
      {(advocacySection === 'semua' || advocacySection === 'pengaduan') && (
        <div className="space-y-4">
          {/* Bar Pencarian, Pemisahan Status, Sortir & Mode Tampilan */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={cmpSearch}
                  onChange={(e) => setCmpSearch(e.target.value)}
                  placeholder="Cari nomor tiket, subjek kasus, kronologi, pelapor, departemen, atau petugas..."
                  className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={cmpSortBy}
                  onChange={(e) =>
                    setCmpSortBy(
                      e.target.value as
                        | 'newest'
                        | 'oldest'
                        | 'urgency'
                        | 'status'
                        | 'department'
                        | 'ticket'
                    )
                  }
                  aria-label="Urutkan tiket pengaduan"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="urgency">Sortir: Prioritas &amp; Urgensi</option>
                  <option value="newest">Sortir: Pengajuan Terbaru</option>
                  <option value="oldest">Sortir: Pengajuan Terlama</option>
                  <option value="status">Sortir: Tahap Penanganan</option>
                  <option value="department">Sortir: Departemen A–Z</option>
                  <option value="ticket">Sortir: Nomor Tiket</option>
                </select>

                <div className="relative flex items-center">
                  <Layers className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={cmpGroupBy}
                    onChange={(e) =>
                      setCmpGroupBy(
                        e.target.value as 'none' | 'status' | 'category' | 'department' | 'urgency'
                      )
                    }
                    aria-label="Pisahkan atau kelompokkan tiket pengaduan"
                    className="rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs font-medium text-slate-700 focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="none">Pisahkan: Gabung Semua</option>
                    <option value="status">Pisahkan per Status</option>
                    <option value="category">Pisahkan per Kategori</option>
                    <option value="urgency">Pisahkan per Urgensi</option>
                    <option value="department">Pisahkan per Departemen</option>
                  </select>
                </div>

                <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setCmpViewMode('cards')}
                    title="Tampilan Kartu Detail"
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                      cmpViewMode === 'cards'
                        ? 'bg-white text-blue-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Kartu
                  </button>
                  <button
                    type="button"
                    onClick={() => setCmpViewMode('table')}
                    title="Tampilan Tabel Ringkas"
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                      cmpViewMode === 'table'
                        ? 'bg-white text-blue-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    Tabel
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCmpAdvancedFilters((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    showCmpAdvancedFilters || activeCmpAdvancedFilterCount > 0
                      ? 'border-blue-900 bg-blue-50 text-blue-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                  Filter Detail
                  {activeCmpAdvancedFilterCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-blue-900 px-1 text-[10px] font-bold text-white">
                      {activeCmpAdvancedFilterCount}
                    </span>
                  )}
                  {showCmpAdvancedFilters ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Strip Pemisah Cepat Status Penanganan */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
              <span className="mr-1 text-[11px] font-semibold text-slate-500">Status:</span>
              {(
                [
                  { value: 'Semua', label: 'Semua', count: complaintStats.total },
                  { value: 'Diajukan', label: 'Diajukan', count: complaintStats.byStatus.Diajukan },
                  { value: 'Verifikasi', label: 'Verifikasi', count: complaintStats.byStatus.Verifikasi },
                  {
                    value: 'Mediasi Bipartit',
                    label: 'Mediasi Bipartit',
                    count: complaintStats.byStatus['Mediasi Bipartit'],
                  },
                  { value: 'Selesai', label: 'Selesai', count: complaintStats.byStatus.Selesai },
                ] as const
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setCmpFilterStatus(item.value)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    cmpFilterStatus === item.value
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.label} ({item.count})
                </button>
              ))}

              {hasActiveCmpFilters && (
                <button
                  type="button"
                  onClick={resetComplaintFilters}
                  className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Filter
                </button>
              )}
            </div>

            {/* Filter Lanjutan Multi-Kriteria */}
            {showCmpAdvancedFilters && (
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2 lg:grid-cols-6">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <ShieldAlert className="h-3 w-3 text-slate-400" />
                    Kategori Kasus
                  </label>
                  <select
                    value={cmpFilterCategory}
                    onChange={(e) =>
                      setCmpFilterCategory(e.target.value as 'Semua' | Complaint['category'])
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Semua">Semua Kategori ({complaintStats.total})</option>
                    {COMPLAINT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat} ({complaintStats.byCategory[cat]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <AlertTriangle className="h-3 w-3 text-slate-400" />
                    Tingkat Urgensi
                  </label>
                  <select
                    value={cmpFilterUrgency}
                    onChange={(e) =>
                      setCmpFilterUrgency(e.target.value as 'Semua' | Complaint['urgency'])
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Semua">Semua Urgensi ({complaintStats.total})</option>
                    {COMPLAINT_URGENCIES.map((urg) => (
                      <option key={urg} value={urg}>
                        {urg} ({complaintStats.byUrgency[urg]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <Building2 className="h-3 w-3 text-slate-400" />
                    Departemen
                  </label>
                  <select
                    value={cmpFilterDept}
                    onChange={(e) => setCmpFilterDept(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Semua">Semua Departemen ({complaintStats.total})</option>
                    {complaintDeptOptions.map(([deptName, count]) => (
                      <option key={deptName} value={deptName}>
                        {deptName} ({count})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <UserCheck className="h-3 w-3 text-slate-400" />
                    Pendamping
                  </label>
                  <select
                    value={cmpFilterOfficer}
                    onChange={(e) => setCmpFilterOfficer(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Semua">Semua Pendamping</option>
                    <option value="__unassigned__">
                      Belum Ditugaskan ({complaintStats.unassignedCount})
                    </option>
                    {officerSuggestions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <Calendar className="h-3 w-3 text-slate-400" />
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={cmpDateFrom}
                    onChange={(e) => setCmpDateFrom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <Clock className="h-3 w-3 text-slate-400" />
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={cmpDateTo}
                    onChange={(e) => setCmpDateTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Daftar / Grup Pengaduan */}
          {filteredComplaints.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <p className="text-xs font-medium text-slate-600">
                Tidak ada tiket pengaduan yang sesuai dengan kriteria pemisahan/filter saat ini.
              </p>
              {hasActiveCmpFilters && (
                <button
                  type="button"
                  onClick={resetComplaintFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Tampilkan Semua Tiket
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {groupedComplaints.map((group) => (
                <div key={group.key} className="space-y-3">
                  {cmpGroupBy !== 'none' && (
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-100/80 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-blue-900" />
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                          {group.label}
                        </h3>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {group.items.length} kasus
                      </span>
                    </div>
                  )}

                  {cmpViewMode === 'cards' ? (
                    <div className="space-y-4">{group.items.map(renderComplaintCard)}</div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Tiket &amp; Tanggal</th>
                            <th className="px-4 py-3">Pelapor &amp; Dept</th>
                            <th className="px-4 py-3">Kategori &amp; Urgensi</th>
                            <th className="px-4 py-3">Subjek Kasus</th>
                            <th className="px-4 py-3">Pendamping</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.items.map((cmp) => {
                            const isExpanded = expandedComplaintId === cmp.id;
                            return (
                              <React.Fragment key={cmp.id}>
                                <tr className={isExpanded ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <p className="font-mono font-bold text-blue-900">
                                      {cmp.ticketNumber}
                                    </p>
                                    <p className="font-mono text-[11px] text-slate-500">
                                      {cmp.createdAt}
                                    </p>
                                  </td>
                                  <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-900">{cmp.authorName}</p>
                                    <p className="text-[11px] text-slate-500">{cmp.departmentName}</p>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap space-y-1">
                                    <p className="font-medium text-slate-800">{cmp.category}</p>
                                    <span
                                      className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${getUrgencyBadgeClass(
                                        cmp.urgency
                                      )}`}
                                    >
                                      {cmp.urgency}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 max-w-xs">
                                    <p className="font-semibold text-slate-900 line-clamp-1">
                                      {cmp.subject}
                                    </p>
                                    <p className="text-[11px] text-slate-500 line-clamp-1">
                                      {cmp.chronology}
                                    </p>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    {cmp.assignedOfficer ? (
                                      <span className="font-medium text-slate-800">
                                        {cmp.assignedOfficer}
                                      </span>
                                    ) : (
                                      <span className="text-amber-700 font-medium">
                                        Belum ditugaskan
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span
                                      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                                        cmp.status
                                      )}`}
                                    >
                                      {cmp.status}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedComplaintId((prev) =>
                                          prev === cmp.id ? null : cmp.id
                                        )
                                      }
                                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-50"
                                    >
                                      {isExpanded ? 'Tutup' : 'Proses Kasus'}
                                    </button>
                                  </td>
                                </tr>
                                {isExpanded && (
                                  <tr>
                                    <td colSpan={7} className="bg-slate-50/70 p-4">
                                      {renderComplaintCard(cmp)}
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BAGIAN 2: ANTRIAN KONSULTASI ANGGOTA */}
      {(advocacySection === 'semua' || advocacySection === 'konsultasi') && (
        <div
          className={`space-y-4 ${
            advocacySection === 'semua' ? 'border-t border-slate-200 pt-6' : ''
          }`}
        >
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Antrian Konsultasi Anggota</h2>
              <p className="text-xs text-slate-500">
                Pisahkan sesi konsultasi berdasarkan status balasan, departemen, dan urutan prioritas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={conSearch}
                  onChange={(e) => setConSearch(e.target.value)}
                  placeholder="Cari topik / anggota..."
                  className="rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <select
                value={conFilterStatus}
                onChange={(e) =>
                  setConFilterStatus(e.target.value as 'Semua' | Consultation['status'])
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="Semua">Semua Status ({consultationsList.length})</option>
                <option value="Menunggu Balasan">Menunggu Balasan</option>
                <option value="Aktif">Aktif</option>
                <option value="Ditutup">Ditutup</option>
              </select>
              <select
                value={conFilterDept}
                onChange={(e) => setConFilterDept(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="Semua">Semua Departemen</option>
                {consultationDeptOptions.map(([deptName, count]) => (
                  <option key={deptName} value={deptName}>
                    {deptName} ({count})
                  </option>
                ))}
              </select>
              <select
                value={conSortBy}
                onChange={(e) =>
                  setConSortBy(e.target.value as 'priority' | 'newest' | 'oldest')
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="priority">Sortir: Menunggu Balasan Dulu</option>
                <option value="newest">Sortir: Terbaru</option>
                <option value="oldest">Sortir: Terlama</option>
              </select>
            </div>
          </div>

          {filteredConsultations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Tidak ada sesi konsultasi untuk filter tersebut.
            </div>
          ) : (
            filteredConsultations.map((con) => (
              <div key={con.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    <strong className="text-slate-900">{con.memberName}</strong> ({con.departmentName}) ·{' '}
                    <span className="font-mono">{con.createdAt}</span>
                  </span>
                  <select
                    value={con.status}
                    disabled={busy}
                    onChange={(e) =>
                      handleChangeConsultStatus(con.id, e.target.value as Consultation['status'])
                    }
                    aria-label="Ubah status konsultasi"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-blue-900 focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Menunggu Balasan">Menunggu Balasan</option>
                    <option value="Aktif">Aktif</option>
                    <option value="Ditutup">Ditutup</option>
                  </select>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{con.topic}</h3>
                <div className="space-y-2">
                  {con.messages.map((m) => (
                    <div key={m.id} className="rounded-lg bg-slate-50 p-3 text-xs">
                      <span className="font-semibold text-slate-900">{m.senderName}: </span>
                      <span className="text-slate-700">{m.text}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={conReply[con.id] || ''}
                    onChange={(e) => setConReply({ ...conReply, [con.id]: e.target.value })}
                    placeholder={
                      con.status === 'Ditutup'
                        ? 'Sesi ditutup (aktifkan kembali untuk membalas)...'
                        : 'Balas konsultasi anggota sebagai Tim Advokasi...'
                    }
                    disabled={con.status === 'Ditutup'}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={busy || con.status === 'Ditutup'}
                    onClick={() => handleReplyConsult(con.id)}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Kirim Balasan
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
