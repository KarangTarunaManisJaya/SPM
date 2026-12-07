import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  EyeOff,
  Filter,
  Image,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
  Wand2,
  X,
} from 'lucide-react';
import { currentJakartaYear, getJakartaNowParts, todayJakartaIso } from '../../lib/jakartaTime';
import { AdminOverviewResponse, api } from '../../lib/api';
import { safeImageUrl } from '../../lib/assetUrl';
import { Department, DuesRecord, LoginLog, OrgOfficer, PublicUser, UserRole } from '../../types/spm';

interface AdminMembersOrgProps {
  mode: 'anggota' | 'pengurus' | 'pengguna';
  currentUser: PublicUser;
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

const ROLE_DETAILS: Record<
  UserRole,
  { label: string; shortDesc: string; badgeClass: string; permissions: string[] }
> = {
  admin: {
    label: 'Administrator',
    shortDesc: 'Akses Penuh Sistem & RBAC',
    badgeClass: 'border-purple-200 bg-purple-50 text-purple-800',
    permissions: [
      'Mengelola seluruh akun pengguna, peran RBAC, reset sandi, dan penghapusan akun',
      'Mengubah pengaturan sistem, identitas organisasi, logo, dan akses halaman tamu',
      'Mengelola anggota, pengurus, departemen, aspirasi, pengaduan, dan konsultasi',
      'Mengelola E-Voting, agenda kegiatan, berita, galeri media, dokumen, dan pengumuman',
      'Mengelola keuangan serikat, mengekspor laporan CSV, dan melihat seluruh log audit/login',
    ],
  },
  pengurus: {
    label: 'Pengurus',
    shortDesc: 'Operasional, Advokasi & Konten',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
    permissions: [
      'Memverifikasi dan memperbarui data anggota serta departemen',
      'Menindaklanjuti aspirasi departemen, kasus pengaduan advokasi, dan konsultasi',
      'Mengelola E-Voting, agenda kegiatan, berita, galeri media, dokumen, dan pengumuman',
      'Mengelola kas keuangan serikat dan mengekspor laporan CSV',
      'Akses penuh ke Portal Anggota (KTA Digital, E-Voting, Forum, Aspirasi)',
    ],
  },
  anggota: {
    label: 'Anggota',
    shortDesc: 'Portal Anggota & Partisipasi',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
    permissions: [
      'Mengakses Portal Anggota, Kartu Tanda Anggota (KTA) Digital, dan verifikasi QR',
      'Memperbarui data profil pribadi, unit kerja, dan kontak',
      'Mengirim aspirasi departemen, pengaduan advokasi, dan konsultasi pengurus',
      'Berpartisipasi dalam E-Voting aktif, Forum Diskusi, dan pendaftaran agenda kegiatan',
      'Melihat riwayat iuran bulanan dan mengunduh dokumen khusus anggota (AD/ART, PKB)',
    ],
  },
};

const RBAC_MATRIX_ROWS: Array<{
  feature: string;
  anggota: boolean;
  pengurus: boolean;
  admin: boolean;
}> = [
  {
    feature: 'Portal Anggota, KTA Digital, Aspirasi, Forum & E-Voting',
    anggota: true,
    pengurus: true,
    admin: true,
  },
  {
    feature: 'Manajemen Anggota, Pengurus & Departemen',
    anggota: false,
    pengurus: true,
    admin: true,
  },
  {
    feature: 'Tindak Lanjut Aspirasi, Pengaduan Advokasi & Konsultasi',
    anggota: false,
    pengurus: true,
    admin: true,
  },
  {
    feature: 'Kelola E-Voting, Agenda, Berita, Galeri Media & Dokumen',
    anggota: false,
    pengurus: true,
    admin: true,
  },
  {
    feature: 'Manajemen Keuangan, Kas Serikat & Ekspor Laporan CSV',
    anggota: false,
    pengurus: true,
    admin: true,
  },
  {
    feature: 'Ubah Hak Akses (RBAC), Reset Kata Sandi & Hapus Akun Pengguna',
    anggota: false,
    pengurus: false,
    admin: true,
  },
  {
    feature: 'Pengaturan Sistem, Logo Organisasi & Konfigurasi Akses Tamu',
    anggota: false,
    pengurus: false,
    admin: true,
  },
];

const SHIFT_OPTIONS: PublicUser['shift'][] = [
  'Shift 1 (Pagi)',
  'Shift 2 (Siang)',
  'Shift 3 (Malam)',
  'Non-Shift (Office)',
];

const DEPARTMENT_CATEGORIES: Department['category'][] = [
  'Operasional & Produksi',
  'Kualitas & Riset',
  'Teknik & Logistik',
  'Korporat & Pendukung',
];

const POSITION_SUGGESTIONS = [
  'Operator Produksi',
  'Analis QC',
  'Staf QA',
  'Teknisi Engineering',
  'Staf Gudang & Logistik',
  'Staf Administrasi',
  'Supervisor Lini',
  'Koordinator Departemen',
  'Kepala Bidang',
  'Anggota Pengurus',
];

const OFFICER_POSITION_DEFAULTS: Record<
  OrgOfficer['position'],
  { defaultOrder: number; defaultResponsibilities: string }
> = {
  Ketua: {
    defaultOrder: 1,
    defaultResponsibilities:
      'Memimpin organisasi serikat, mewakili pekerja dalam perundingan tingkat manajemen & PKB, serta mengoordinasikan seluruh program kerja pengurus.',
  },
  'Wakil Ketua': {
    defaultOrder: 2,
    defaultResponsibilities:
      'Membantu Ketua mengoordinasikan bidang strategis, menggantikan peran pimpinan saat berhalangan, serta memantau pelaksanaan program kerja.',
  },
  Sekretaris: {
    defaultOrder: 3,
    defaultResponsibilities:
      'Mengelola kesekretariatan, risalah rapat, administrasi keanggotaan, surat-menyurat resmi, serta dokumentasi organisasi.',
  },
  'Wakil Sekretaris': {
    defaultOrder: 4,
    defaultResponsibilities:
      'Membantu Sekretaris dalam tata kelola arsip digital, pengumuman anggota, dan pendampingan administrasi departemen.',
  },
  Bendahara: {
    defaultOrder: 5,
    defaultResponsibilities:
      'Mengelola anggaran, pencatatan iuran anggota, kas operasional, serta menyusun laporan transparansi keuangan serikat.',
  },
  'Wakil Bendahara': {
    defaultOrder: 6,
    defaultResponsibilities:
      'Membantu Bendahara melakukan rekonsiliasi iuran bulanan, verifikasi bukti pengeluaran, dan arsip keuangan.',
  },
  'Kepala Bidang': {
    defaultOrder: 7,
    defaultResponsibilities:
      'Memimpin program kerja bidang terkait, menindaklanjuti aspirasi atau kasus advokasi anggota, dan melaporkan progres ke pengurus inti.',
  },
  'Anggota Pengurus': {
    defaultOrder: 8,
    defaultResponsibilities:
      'Mendukung pelaksanaan agenda serikat, pendampingan anggota di unit kerja/departemen, dan sosialisasi kebijakan PKB.',
  },
};

const OFFICER_POSITION_OPTIONS = Object.keys(
  OFFICER_POSITION_DEFAULTS
) as OrgOfficer['position'][];

const DIVISION_SUGGESTIONS = [
  'Pengurus Inti / Harian',
  'Bidang Advokasi & Hukum',
  'Bidang Kesejahteraan & K3',
  'Bidang Organisasi & Kaderisasi',
  'Bidang Pendidikan & Pelatihan',
  'Bidang Hubungan Industrial & PKB',
  'Bidang Media & Informasi',
];

function getTodayIsoDate(): string {
  return todayJakartaIso();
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

function getCurrentIndonesianPeriod(): string {
  const { month, year } = getJakartaNowParts();
  return `${INDONESIAN_MONTHS[month - 1] || INDONESIAN_MONTHS[0]} ${year}`;
}

function csvEscapeCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\u0000-\u0020]+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function suggestShiftForDepartment(dept?: Department): PublicUser['shift'] {
  if (!dept) return 'Shift 1 (Pagi)';
  if (dept.category === 'Korporat & Pendukung' || dept.category === 'Kualitas & Riset') {
    return 'Non-Shift (Office)';
  }
  return 'Shift 1 (Pagi)';
}

function suggestPositionForDepartment(dept?: Department): string {
  if (!dept) return 'Operator Produksi';
  const name = dept.name.toLowerCase();
  if (name.includes('qc') || name.includes('quality control')) return 'Analis QC';
  if (name.includes('qa') || name.includes('quality assurance')) return 'Staf QA';
  if (name.includes('r&d') || name.includes('formulasi') || name.includes('registrasi')) {
    return 'Staf Riset & Pengembangan';
  }
  if (name.includes('engineering') || name.includes('utility') || name.includes('maintenance')) {
    return 'Teknisi Engineering';
  }
  if (name.includes('warehouse') || name.includes('logistik') || name.includes('ppic')) {
    return 'Staf Gudang & Logistik';
  }
  if (dept.category === 'Korporat & Pendukung') return 'Staf Administrasi';
  return 'Operator Produksi';
}

function buildUniqueUsernameFromName(fullName: string, users: PublicUser[]): string {
  const parts = fullName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  const rawBase = parts.slice(0, 2).join('.').slice(0, 24);
  const safeBase = rawBase === 'administrator' ? 'anggota.spm' : rawBase;
  let candidate = safeBase;
  let suffix = 2;
  while (
    candidate === 'administrator' ||
    users.some((u) => (u.username || '').toLowerCase() === candidate)
  ) {
    candidate = `${safeBase}${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function buildUniqueEmailFromName(fullName: string, users: PublicUser[]): string {
  const slug = buildUniqueUsernameFromName(fullName, users);
  if (!slug) return '';
  let candidate = `${slug}@spmfarmasi.or.id`;
  let suffix = 2;
  while (users.some((u) => (u.email || '').toLowerCase() === candidate)) {
    candidate = `${slug}${suffix}@spmfarmasi.or.id`;
    suffix += 1;
  }
  return candidate;
}

function buildUniqueNik(users: PublicUser[]): string {
  const yearPrefix = String(currentJakartaYear()).slice(-2);
  let seq = users.length + 101;
  let candidate = `FRM-${yearPrefix}${String(seq).padStart(4, '0')}`;
  while (users.some((u) => (u.nik || '').toLowerCase() === candidate.toLowerCase())) {
    seq += 1;
    candidate = `FRM-${yearPrefix}${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

function generateReadablePassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const pick = (pool: string, idx: number) => pool[idx % pool.length];
  const bytes = new Uint8Array(6);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return `Spm#${pick(digits, bytes[0])}${pick(digits, bytes[1])}${pick(digits, bytes[2])}${pick(upper, bytes[3])}${pick(lower, bytes[4])}${pick(lower, bytes[5])}`;
}

export const AdminMembersOrg: React.FC<AdminMembersOrgProps> = ({
  mode,
  currentUser,
  data,
  onRefresh,
}) => {
  const departmentsList = data.departments ?? [];
  const usersList = data.users ?? [];
  const officersList = data.officers ?? [];
  const loginLogsList = data.loginLogs ?? [];
  const aspirationsList = data.aspirations ?? [];
  const complaintsList = data.complaints ?? [];
  const pollsList = data.polls ?? [];
  const eventsList = data.events ?? [];
  const duesList = data.dues ?? [];

  const [search, setSearch] = useState('');
  const [deptCategoryFilter, setDeptCategoryFilter] = useState<'all' | Department['category']>('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktif' | 'pending' | 'nonaktif'>('all');
  const [shiftFilter, setShiftFilter] = useState<'all' | PublicUser['shift']>('all');
  const [duesFilter, setDuesFilter] = useState<
    'all' | 'Lunas' | 'Menunggu Verifikasi' | 'Tertunggak' | 'Belum Tercatat'
  >('all');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'memberId' | 'name' | 'department'>('newest');
  const [joinDateFrom, setJoinDateFrom] = useState('');
  const [joinDateTo, setJoinDateTo] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkDepartmentId, setBulkDepartmentId] = useState(
    departmentsList.find((d) => d.active)?.id || departmentsList[0]?.id || ''
  );
  const [bulkShift, setBulkShift] = useState<PublicUser['shift']>('Shift 1 (Pagi)');
  const [showRbacMatrix, setShowRbacMatrix] = useState(false);

  // Add Member / User state
  const defaultAddDept = departmentsList.find((d) => d.active) || departmentsList[0];
  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uNik, setUNik] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uMemberId, setUMemberId] = useState('');
  const [uJoinDate, setUJoinDate] = useState(() => getTodayIsoDate());
  const [uDept, setUDept] = useState(defaultAddDept?.id || 'dept-3');
  const [uPos, setUPos] = useState(() => suggestPositionForDepartment(defaultAddDept));
  const [uShift, setUShift] = useState<PublicUser['shift']>(() =>
    suggestShiftForDepartment(defaultAddDept)
  );
  const [uPhone, setUPhone] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uShowPassword, setUShowPassword] = useState(false);
  const [uRole, setURole] = useState<UserRole>('anggota');
  const [uStatus, setUStatus] = useState<PublicUser['status']>('aktif');
  const [uAutoMode, setUAutoMode] = useState(true);
  const [uUsernameTouched, setUUsernameTouched] = useState(false);
  const [uEmailTouched, setUEmailTouched] = useState(false);
  const [uShiftTouched, setUShiftTouched] = useState(false);
  const [uPosTouched, setUPosTouched] = useState(false);
  const [uCreateInitialDues, setUCreateInitialDues] = useState(true);
  const [uSendWelcomeNotif, setUSendWelcomeNotif] = useState(true);
  const [uSyncOfficer, setUSyncOfficer] = useState(true);

  // Detail & Edit User Modal state
  const [detailUser, setDetailUser] = useState<PublicUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editNik, setEditNik] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDeptId, setEditDeptId] = useState('');
  const [editPos, setEditPos] = useState('');
  const [editShift, setEditShift] = useState<PublicUser['shift']>('Shift 1 (Pagi)');
  const [editRole, setEditRole] = useState<UserRole>('anggota');
  const [editStatus, setEditStatus] = useState<PublicUser['status']>('aktif');
  const [editNewPassword, setEditNewPassword] = useState('');

  // Delete Confirmation Modal state
  const [deleteTargetUser, setDeleteTargetUser] = useState<PublicUser | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);

  // Add / Edit Officer state
  const defaultOfficerPeriod = data.settings?.activePeriod || '2026-2029';
  const [editingOfficerId, setEditingOfficerId] = useState<string | null>(null);
  const [oSelectedMemberId, setOSelectedMemberId] = useState('');
  const [oMemberSearch, setOMemberSearch] = useState('');
  const [oName, setOName] = useState('');
  const [oPos, setOPos] = useState<OrgOfficer['position']>('Kepala Bidang');
  const [oDiv, setODiv] = useState('');
  const [oDeptId, setODeptId] = useState('');
  const [oEmail, setOEmail] = useState('');
  const [oPeriod, setOPeriod] = useState(defaultOfficerPeriod);
  const [oIsCurrent, setOIsCurrent] = useState(true);
  const [oOrderIndex, setOOrderIndex] = useState<number>(7);
  const [oOrderTouched, setOOrderTouched] = useState(false);
  const [oPhotoUrl, setOPhotoUrl] = useState('');
  const [oPhotoPreviewError, setOPhotoPreviewError] = useState(false);
  const [oResp, setOResp] = useState('');

  const [busy, setBusy] = useState(false);
  const [updatingStatusUserId, setUpdatingStatusUserId] = useState<string | null>(null);
  const [reviewingUserId, setReviewingUserId] = useState<string | null>(null);
  const [confirmRejectUserId, setConfirmRejectUserId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setNoticeMsg('');
    setSelectedUserIds([]);
    setDeptCategoryFilter('all');
    setDuesFilter('all');
    setRoleFilter('all');
    setShiftFilter('all');
    setDetailUser(null);
    setDeleteTargetUser(null);
    setBulkDeleteConfirmOpen(false);
    setEditingOfficerId(null);
    setOSelectedMemberId('');
    setOMemberSearch('');
    setOPhotoPreviewError(false);
  }, [mode]);

  useEffect(() => {
    if (!detailUser && !deleteTargetUser && !bulkDeleteConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        if (bulkDeleteConfirmOpen) setBulkDeleteConfirmOpen(false);
        else if (deleteTargetUser) setDeleteTargetUser(null);
        else if (detailUser) setDetailUser(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, bulkDeleteConfirmOpen, deleteTargetUser, detailUser]);

  const visibleMemberUsers = useMemo(
    () =>
      usersList.filter(
        (u) =>
          u.id !== 'usr-superadmin' &&
          u.username?.toLowerCase() !== 'administrator' &&
          u.memberId?.toUpperCase() !== 'SPM-ADM-0000' &&
          u.email?.toLowerCase() !== 'administrator@spmfarmasi.or.id'
      ),
    [usersList]
  );

  useEffect(() => {
    const validIds = new Set(visibleMemberUsers.map((u) => u.id));
    setSelectedUserIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [visibleMemberUsers]);

  useEffect(() => {
    if (
      (!bulkDepartmentId || !departmentsList.some((d) => d.id === bulkDepartmentId)) &&
      departmentsList.length > 0
    ) {
      setBulkDepartmentId(departmentsList.find((d) => d.active)?.id || departmentsList[0].id);
    }
  }, [bulkDepartmentId, departmentsList]);

  const departmentMap = useMemo(
    () => new Map(departmentsList.map((d) => [d.id, d])),
    [departmentsList]
  );

  const lastLoginByUserId = useMemo(() => {
    const map = new Map<string, LoginLog>();
    for (const log of loginLogsList) {
      if (!log.userId) continue;
      if (!map.has(log.userId)) {
        map.set(log.userId, log);
      }
    }
    return map;
  }, [loginLogsList]);

  const participationStatsByUserId = useMemo(() => {
    const map = new Map<
      string,
      { aspirations: number; complaints: number; polls: number; events: number; dues: number }
    >();
    const ensure = (uid: string) => {
      let item = map.get(uid);
      if (!item) {
        item = { aspirations: 0, complaints: 0, polls: 0, events: 0, dues: 0 };
        map.set(uid, item);
      }
      return item;
    };
    for (const a of aspirationsList) {
      if (a.userId) ensure(a.userId).aspirations += 1;
    }
    for (const c of complaintsList) {
      if (c.userId) ensure(c.userId).complaints += 1;
    }
    for (const p of pollsList) {
      for (const uid of p.votedUserIds || []) {
        ensure(uid).polls += 1;
      }
    }
    for (const ev of eventsList) {
      for (const uid of ev.registeredUserIds || []) {
        ensure(uid).events += 1;
      }
    }
    for (const d of duesList) {
      if (d.userId) ensure(d.userId).dues += 1;
    }
    return map;
  }, [aspirationsList, complaintsList, duesList, eventsList, pollsList]);

  const currentPeriodLabel = useMemo(() => getCurrentIndonesianPeriod(), []);

  const latestDuesByUserId = useMemo(() => {
    const map = new Map<string, DuesRecord>();
    for (const d of duesList) {
      if (!d.userId) continue;
      const existing = map.get(d.userId);
      if (!existing || (d.period === currentPeriodLabel && existing.period !== currentPeriodLabel)) {
        map.set(d.userId, d);
      }
    }
    return map;
  }, [currentPeriodLabel, duesList]);

  const photoMediaAssets = useMemo(
    () => (data.mediaAssets ?? []).filter((m) => m.kind === 'photo'),
    [data.mediaAssets]
  );

  const memberByIdMap = useMemo(
    () => new Map(visibleMemberUsers.map((u) => [u.id, u])),
    [visibleMemberUsers]
  );

  const resolveOfficerMember = (off: OrgOfficer): PublicUser | undefined => {
    if (off.userId && memberByIdMap.has(off.userId)) {
      return memberByIdMap.get(off.userId);
    }
    if (off.memberId) {
      const byKta = visibleMemberUsers.find(
        (u) => u.memberId.toLowerCase() === off.memberId!.toLowerCase()
      );
      if (byKta) return byKta;
    }
    const cleanName = (off.name || '').trim().toLowerCase();
    if (cleanName) {
      const byName = visibleMemberUsers.find((u) => u.name.trim().toLowerCase() === cleanName);
      if (byName) return byName;
    }
    const cleanEmail = (off.email || '').trim().toLowerCase();
    if (cleanEmail) {
      return visibleMemberUsers.find((u) => u.email.trim().toLowerCase() === cleanEmail);
    }
    return undefined;
  };

  const selectedOfficerMember = oSelectedMemberId
    ? memberByIdMap.get(oSelectedMemberId)
    : undefined;

  const filteredOfficerMemberOptions = useMemo(() => {
    const q = oMemberSearch.trim().toLowerCase();
    const sorted = [...visibleMemberUsers].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    if (!q) return sorted;
    return sorted.filter((u) => {
      if (u.id === oSelectedMemberId) return true;
      const dept = departmentMap.get(u.departmentId);
      return (
        u.name.toLowerCase().includes(q) ||
        u.memberId.toLowerCase().includes(q) ||
        u.nik.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (dept?.name || '').toLowerCase().includes(q)
      );
    });
  }, [departmentMap, oMemberSearch, oSelectedMemberId, visibleMemberUsers]);

  const sortedOfficers = useMemo(() => {
    return [...officersList].sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      const orderDiff = (a.orderIndex ?? 999) - (b.orderIndex ?? 999);
      if (orderDiff !== 0) return orderDiff;
      return (a.name || '').localeCompare(b.name || '', 'id');
    });
  }, [officersList]);

  const memberCountByDeptId = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of visibleMemberUsers) {
      if (!u.departmentId) continue;
      map.set(u.departmentId, (map.get(u.departmentId) || 0) + 1);
    }
    return map;
  }, [visibleMemberUsers]);

  const filteredDepartments = useMemo(() => {
    if (deptCategoryFilter === 'all') return departmentsList;
    return departmentsList.filter((d) => d.category === deptCategoryFilter);
  }, [departmentsList, deptCategoryFilter]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = visibleMemberUsers.filter((u) => {
      const dept = departmentMap.get(u.departmentId);
      const matchDeptCategory =
        deptCategoryFilter === 'all' || dept?.category === deptCategoryFilter;
      const matchDept = deptFilter === 'all' || u.departmentId === deptFilter;
      const matchStatus = statusFilter === 'all' || u.status === statusFilter;
      const matchShift = shiftFilter === 'all' || u.shift === shiftFilter;
      const matchRole = mode !== 'pengguna' || roleFilter === 'all' || u.role === roleFilter;
      if (!matchDeptCategory || !matchDept || !matchStatus || !matchShift || !matchRole) {
        return false;
      }

      if (mode === 'anggota' && duesFilter !== 'all') {
        const latestDue = latestDuesByUserId.get(u.id);
        if (duesFilter === 'Belum Tercatat') {
          if (latestDue) return false;
        } else if (!latestDue || latestDue.status !== duesFilter) {
          return false;
        }
      }

      const normalizedJoinDate = (u.joinDate || '').slice(0, 10);
      if (joinDateFrom && (!normalizedJoinDate || normalizedJoinDate < joinDateFrom)) {
        return false;
      }
      if (joinDateTo && (!normalizedJoinDate || normalizedJoinDate > joinDateTo)) {
        return false;
      }

      if (!q) return true;
      const deptName = dept?.name?.toLowerCase() || '';
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.nik || '').toLowerCase().includes(q) ||
        (u.memberId || '').toLowerCase().includes(q) ||
        (u.positionTitle || '').toLowerCase().includes(q) ||
        (u.shift || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        deptName.includes(q) ||
        normalizedJoinDate.includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'name') {
        return (a.name || '').localeCompare(b.name || '', 'id');
      }
      if (sortBy === 'memberId') {
        return (a.memberId || '').localeCompare(b.memberId || '', 'id');
      }
      if (sortBy === 'department') {
        const da = departmentMap.get(a.departmentId)?.name || '';
        const db = departmentMap.get(b.departmentId)?.name || '';
        return da.localeCompare(db, 'id') || (a.name || '').localeCompare(b.name || '', 'id');
      }
      const dateCmp = (b.joinDate || '').localeCompare(a.joinDate || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.memberId || '').localeCompare(a.memberId || '', 'id');
    });
    return sorted;
  }, [
    visibleMemberUsers,
    departmentMap,
    deptCategoryFilter,
    deptFilter,
    duesFilter,
    joinDateFrom,
    joinDateTo,
    latestDuesByUserId,
    mode,
    roleFilter,
    search,
    shiftFilter,
    sortBy,
    statusFilter,
  ]);

  const selectedIdSet = useMemo(() => new Set(selectedUserIds), [selectedUserIds]);
  const visibleSelectedCount = useMemo(
    () => filteredUsers.filter((u) => selectedIdSet.has(u.id)).length,
    [filteredUsers, selectedIdSet]
  );

  const statusSummary = useMemo(() => {
    let aktif = 0;
    let pending = 0;
    let nonaktif = 0;
    let roleAdmin = 0;
    let rolePengurus = 0;
    let roleAnggota = 0;

    for (const u of visibleMemberUsers) {
      if (u.status === 'aktif') aktif += 1;
      else if (u.status === 'pending') pending += 1;
      else nonaktif += 1;

      if (u.role === 'admin') roleAdmin += 1;
      else if (u.role === 'pengurus') rolePengurus += 1;
      else roleAnggota += 1;
    }
    const total = visibleMemberUsers.length;
    const toPct = (count: number) => (total > 0 ? Math.round((count / total) * 100) : 0);
    const aktifWidth = total > 0 ? (aktif / total) * 1000 : 0;
    const pendingWidth = total > 0 ? (pending / total) * 1000 : 0;
    const nonaktifWidth = total > 0 ? Math.max(0, 1000 - aktifWidth - pendingWidth) : 0;
    return {
      total,
      aktif,
      pending,
      nonaktif,
      roleAdmin,
      rolePengurus,
      roleAnggota,
      aktifPct: toPct(aktif),
      pendingPct: toPct(pending),
      nonaktifPct: toPct(nonaktif),
      aktifWidth,
      pendingWidth,
      nonaktifWidth,
    };
  }, [visibleMemberUsers]);

  const pendingApplicantUsers = useMemo(
    () => visibleMemberUsers.filter((u) => u.status === 'pending'),
    [visibleMemberUsers]
  );

  const memberAutomationStats = useMemo(() => {
    const monthPrefix = getTodayIsoDate().slice(0, 7);
    const currentDuesByUser = new Map<string, DuesRecord>();
    for (const d of duesList) {
      if (d.period === currentPeriodLabel && d.userId) {
        currentDuesByUser.set(d.userId, d);
      }
    }

    let pendingCount = 0;
    let missingDuesCount = 0;
    let missingUsernameCount = 0;
    let joinedThisMonthCount = 0;
    let duesRecordedThisMonthCount = 0;
    let duesPaidThisMonthCount = 0;
    const activeDeptIds = new Set<string>();
    const shiftCounts: Record<PublicUser['shift'], number> = {
      'Shift 1 (Pagi)': 0,
      'Shift 2 (Siang)': 0,
      'Shift 3 (Malam)': 0,
      'Non-Shift (Office)': 0,
    };

    for (const u of visibleMemberUsers) {
      if (u.status === 'pending') pendingCount += 1;
      if (!u.username || !u.username.trim()) missingUsernameCount += 1;
      if ((u.joinDate || '').startsWith(monthPrefix)) joinedThisMonthCount += 1;
      if (shiftCounts[u.shift] !== undefined) {
        shiftCounts[u.shift] += 1;
      }
      if (u.status === 'aktif') {
        if (u.departmentId) activeDeptIds.add(u.departmentId);
        const curDue = currentDuesByUser.get(u.id);
        if (!curDue) {
          missingDuesCount += 1;
        } else {
          duesRecordedThisMonthCount += 1;
          if (curDue.status === 'Lunas') duesPaidThisMonthCount += 1;
        }
      }
    }

    return {
      pendingCount,
      missingDuesCount,
      missingUsernameCount,
      joinedThisMonthCount,
      duesRecordedThisMonthCount,
      duesPaidThisMonthCount,
      activeDeptCount: activeDeptIds.size,
      shiftCounts,
    };
  }, [currentPeriodLabel, duesList, visibleMemberUsers]);

  const nextPredictedMemberId = useMemo(() => {
    let maxNum = 600;
    for (const u of usersList) {
      const match = /^SPM-FRM-(\d+)$/i.exec(u.memberId || '');
      if (match) {
        const n = Number(match[1]);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    }
    return `SPM-FRM-${String(maxNum + 1).padStart(4, '0')}`;
  }, [usersList]);

  const addFormConflicts = useMemo(() => {
    const cleanNik = uNik.trim().toLowerCase();
    const cleanEmail = uEmail.trim().toLowerCase();
    const cleanUsername = uUsername.trim().toLowerCase();
    const cleanMemberId = uMemberId.trim().toUpperCase();

    return {
      nikExists: Boolean(cleanNik && usersList.some((u) => (u.nik || '').toLowerCase() === cleanNik)),
      emailExists: Boolean(
        cleanEmail && usersList.some((u) => (u.email || '').toLowerCase() === cleanEmail)
      ),
      usernameExists: Boolean(
        cleanUsername &&
          (cleanUsername === 'administrator' ||
            usersList.some((u) => (u.username || '').toLowerCase() === cleanUsername))
      ),
      memberIdExists: Boolean(
        cleanMemberId &&
          (cleanMemberId === 'SPM-ADM-0000' ||
            usersList.some((u) => (u.memberId || '').toUpperCase() === cleanMemberId))
      ),
    };
  }, [uEmail, uMemberId, uNik, uUsername, usersList]);

  const selectedAddDept = useMemo(
    () => departmentMap.get(uDept) || departmentsList.find((d) => d.active) || departmentsList[0],
    [departmentMap, departmentsList, uDept]
  );

  const resetAddUserForm = (keepOpen = true) => {
    const initialDept = departmentsList.find((d) => d.active) || departmentsList[0];
    setUName('');
    setUNik('');
    setUUsername('');
    setUEmail('');
    setUMemberId('');
    setUJoinDate(getTodayIsoDate());
    setUDept(initialDept?.id || 'dept-3');
    setUPos(uAutoMode ? suggestPositionForDepartment(initialDept) : '');
    setUShift(suggestShiftForDepartment(initialDept));
    setUPhone('');
    setUPassword('');
    setUShowPassword(false);
    setURole('anggota');
    setUStatus('aktif');
    setUUsernameTouched(false);
    setUEmailTouched(false);
    setUShiftTouched(false);
    setUPosTouched(false);
    setUCreateInitialDues(true);
    setUSendWelcomeNotif(true);
    setUSyncOfficer(true);
    setShowAddUser(keepOpen);
  };

  const handleAddNameChange = (value: string) => {
    setUName(value);
    if (!uAutoMode) return;
    if (!uUsernameTouched) {
      setUUsername(value.trim() ? buildUniqueUsernameFromName(value, usersList) : '');
    }
    if (!uEmailTouched) {
      setUEmail(value.trim() ? buildUniqueEmailFromName(value, usersList) : '');
    }
  };

  const handleAddDeptChange = (deptId: string) => {
    setUDept(deptId);
    if (!uAutoMode) return;
    const dept = departmentMap.get(deptId);
    if (!uShiftTouched) {
      setUShift(suggestShiftForDepartment(dept));
    }
    if (!uPosTouched) {
      setUPos(suggestPositionForDepartment(dept));
    }
  };

  const handleAutoCompleteFields = () => {
    const dept = selectedAddDept;
    if (!uNik.trim()) {
      setUNik(buildUniqueNik(usersList));
    }
    if (uName.trim()) {
      setUUsername(buildUniqueUsernameFromName(uName, usersList));
      setUUsernameTouched(false);
      if (!uEmail.trim()) {
        setUEmail(buildUniqueEmailFromName(uName, usersList));
        setUEmailTouched(false);
      }
    }
    if (!uPos.trim()) {
      setUPos(suggestPositionForDepartment(dept));
      setUPosTouched(false);
    }
    setUShift(suggestShiftForDepartment(dept));
    setUShiftTouched(false);
    if (!uJoinDate) {
      setUJoinDate(getTodayIsoDate());
    }
    if (!uPassword.trim()) {
      setUPassword(generateReadablePassword());
      setUShowPassword(true);
    }
  };

  const openDetailModal = (user: PublicUser) => {
    setDetailUser(user);
    setEditName(user.name || '');
    setEditNik(user.nik || '');
    setEditEmail(user.email || '');
    setEditUsername(user.username || '');
    setEditPhone(user.phone || '');
    setEditDeptId(user.departmentId || departmentsList[0]?.id || '');
    setEditPos(user.positionTitle || '');
    setEditShift(user.shift || 'Shift 1 (Pagi)');
    setEditRole(user.role);
    setEditStatus(user.status);
    setEditNewPassword('');
    setErrorMsg('');
    setNoticeMsg('');
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      addFormConflicts.nikExists ||
      addFormConflicts.emailExists ||
      addFormConflicts.usernameExists ||
      addFormConflicts.memberIdExists
    ) {
      setErrorMsg('Periksa kolom yang ditandai duplikat (NIK, Email, Username, atau No. KTA) sebelum menyimpan.');
      return;
    }
    const trimmedPassword = uPassword.trim();
    if (trimmedPassword && trimmedPassword.length < 8) {
      setErrorMsg('Kata sandi awal minimal harus 8 karakter.');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const res = await api.adminCreateUser({
        name: uName.trim(),
        nik: uNik.trim(),
        email: uEmail.trim(),
        username: uUsername.trim() || undefined,
        memberId: uMemberId.trim() || undefined,
        joinDate: uJoinDate || undefined,
        departmentId: uDept,
        positionTitle: uPos.trim() || suggestPositionForDepartment(selectedAddDept),
        shift: uShift,
        phone: uPhone.trim() || '-',
        password: trimmedPassword || undefined,
        role: currentUser.role === 'admin' ? uRole : 'anggota',
        status: uStatus,
        autoUsername: uAutoMode,
        createInitialDues: uCreateInitialDues && uStatus !== 'nonaktif',
        sendWelcomeNotification: uSendWelcomeNotif,
        syncOfficerIfPengurus: uSyncOfficer && currentUser.role === 'admin' && uRole === 'pengurus',
      });

      const autoSummary = [
        res.user.username ? `username @${res.user.username}` : '',
        res.generatedPassword ? `sandi sementara: ${res.generatedPassword}` : '',
        res.createdDues ? 'iuran bulan berjalan dicatat' : '',
        res.createdNotification ? 'notifikasi selamat datang dikirim' : '',
        res.createdOfficer ? 'ditambahkan ke struktur pengurus' : '',
      ]
        .filter(Boolean)
        .join(', ');

      resetAddUserForm(false);
      setNoticeMsg(
        `Anggota baru ${res.user.name} (${res.user.memberId}) berhasil disimpan${
          autoSummary ? ` — ${autoSummary}` : ''
        }.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan anggota baru.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDetailUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailUser) return;
    const cleanEditUsername = editUsername.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (cleanEditUsername.length < 3) {
      setErrorMsg('Username login wajib diisi minimal 3 karakter agar anggota dapat masuk program.');
      return;
    }
    if (editNewPassword.trim() && editNewPassword.trim().length < 8) {
      setErrorMsg('Kata sandi baru minimal harus 8 karakter.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const payload: Record<string, unknown> = {
        name: editName.trim(),
        nik: editNik.trim(),
        email: editEmail.trim(),
        username: editUsername.trim(),
        phone: editPhone.trim() || '-',
        departmentId: editDeptId,
        positionTitle: editPos.trim() || 'Karyawan',
        shift: editShift,
        status: editStatus,
      };
      if (currentUser.role === 'admin') {
        payload.role = editRole;
        if (editNewPassword.trim()) {
          payload.newPassword = editNewPassword.trim();
        }
      }
      const res = await api.adminUpdateUser(detailUser.id, payload);
      setDetailUser(res.user);
      setEditNewPassword('');
      setNoticeMsg(
        `Perubahan akun ${res.user.name} (${res.user.memberId}) berhasil disimpan.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui data akun pengguna.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTargetUser) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const targetName = deleteTargetUser.name;
      const targetMemberId = deleteTargetUser.memberId;
      await api.adminDeleteUser(deleteTargetUser.id);
      if (detailUser?.id === deleteTargetUser.id) {
        setDetailUser(null);
      }
      setSelectedUserIds((prev) => prev.filter((id) => id !== deleteTargetUser.id));
      setDeleteTargetUser(null);
      setNoticeMsg(`Akun ${targetName} (${targetMemberId}) berhasil dihapus permanen dari sistem.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus akun pengguna.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatusChange = async (
    user: PublicUser,
    nextStatus: PublicUser['status']
  ) => {
    if (nextStatus === user.status) return;
    if (user.id === currentUser.id && nextStatus === 'nonaktif') {
      setErrorMsg('Anda tidak dapat menonaktifkan akun Anda sendiri.');
      setNoticeMsg('');
      return;
    }
    setUpdatingStatusUserId(user.id);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateUser(user.id, { status: nextStatus });
      const statusLabel =
        nextStatus === 'aktif' ? 'Aktif' : nextStatus === 'pending' ? 'Pending' : 'Nonaktif';
      setNoticeMsg(`Status keanggotaan ${user.name} diperbarui menjadi "${statusLabel}".`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status anggota.');
    } finally {
      setUpdatingStatusUserId(null);
    }
  };

  const handleToggleUserStatus = async (user: PublicUser) => {
    const nextStatus: PublicUser['status'] = user.status === 'aktif' ? 'nonaktif' : 'aktif';
    await handleQuickStatusChange(user, nextStatus);
  };

  const handleReviewRegistration = async (
    user: PublicUser,
    decision: 'approve' | 'reject'
  ) => {
    setReviewingUserId(user.id);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminReviewRegistration(user.id, decision);
      setConfirmRejectUserId(null);
      setNoticeMsg(
        decision === 'approve'
          ? `Permintaan registrasi ${user.name} (@${user.username || '-'}) diterima. Akun kini aktif dan dapat digunakan untuk login.`
          : `Permintaan registrasi ${user.name} (@${user.username || '-'}) telah ditolak dan dihapus dari daftar pendaftar.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memproses persetujuan registrasi anggota.'
      );
    } finally {
      setReviewingUserId(null);
    }
  };

  const handleChangeRole = async (user: PublicUser, role: UserRole) => {
    if (role === user.role) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateUser(user.id, { role });
      setNoticeMsg(`Peran akses ${user.name} diubah menjadi "${ROLE_DETAILS[role].label}".`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah peran pengguna.');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkStatusChange = async (status: 'aktif' | 'nonaktif') => {
    if (selectedUserIds.length === 0) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const res = await api.adminBulkUpdateUsers({
        userIds: selectedUserIds,
        status,
      });
      const label = status === 'aktif' ? 'Aktif' : 'Nonaktif';
      setNoticeMsg(
        res.skippedSelf
          ? `Status ${res.updatedCount} anggota diubah menjadi "${label}" (akun Anda sendiri tidak dinonaktifkan).`
          : `Status ${res.updatedCount} anggota berhasil diubah menjadi "${label}".`
      );
      setSelectedUserIds([]);
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui status anggota secara massal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBulkAssignDepartment = async () => {
    if (selectedUserIds.length === 0 || !bulkDepartmentId) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const res = await api.adminBulkUpdateUsers({
        userIds: selectedUserIds,
        departmentId: bulkDepartmentId,
      });
      const deptName =
        departmentsList.find((d) => d.id === bulkDepartmentId)?.name || 'departemen terpilih';
      setNoticeMsg(`${res.updatedCount} anggota berhasil ditetapkan ke departemen ${deptName}.`);
      setSelectedUserIds([]);
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menetapkan departemen anggota secara massal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBulkAssignShift = async () => {
    if (selectedUserIds.length === 0 || !bulkShift) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const res = await api.adminBulkUpdateUsers({
        userIds: selectedUserIds,
        shift: bulkShift,
      });
      setNoticeMsg(`${res.updatedCount} anggota berhasil diatur ke ${bulkShift}.`);
      setSelectedUserIds([]);
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menetapkan shift kerja secara massal.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAutoSync = async (
    action: 'verify_pending' | 'generate_dues' | 'fill_usernames' | 'sync_all'
  ) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const res = await api.adminAutoSyncUsers(action);
      const parts = [
        res.verifiedCount > 0 ? `${res.verifiedCount} pendaftar pending diaktifkan` : '',
        res.duesCreatedCount > 0
          ? `${res.duesCreatedCount} tagihan iuran ${res.period} dibuat otomatis`
          : '',
        res.usernamesFilledCount > 0
          ? `${res.usernamesFilledCount} username login dilengkapi otomatis`
          : '',
      ].filter(Boolean);
      setNoticeMsg(
        parts.length > 0
          ? `Otomatisasi selesai: ${parts.join(', ')}.`
          : `Semua data anggota sudah sinkron dan lengkap untuk periode ${res.period}.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menjalankan otomatisasi data anggota.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportFilteredCsv = () => {
    if (filteredUsers.length === 0) return;
    const headers = [
      'No. KTA',
      'NIK',
      'Username',
      'Nama Lengkap',
      'Email',
      'No. Telepon',
      'Departemen',
      'Kategori Departemen',
      'Jabatan',
      'Shift Kerja',
      'Tanggal Bergabung',
      'Peran',
      'Status Keanggotaan',
      'Status Iuran Terakhir',
      'Periode Iuran',
      'Partisipasi (Voting/Aspirasi/Agenda)',
    ];
    const rows = filteredUsers.map((u) => {
      const dept = departmentMap.get(u.departmentId);
      const dues = latestDuesByUserId.get(u.id);
      const stats = participationStatsByUserId.get(u.id);
      return [
        u.memberId,
        u.nik,
        u.username || '-',
        u.name,
        u.email,
        u.phone || '-',
        dept?.name || '-',
        dept?.category || '-',
        u.positionTitle || '-',
        u.shift,
        u.joinDate || '-',
        ROLE_DETAILS[u.role]?.label || u.role,
        u.status,
        dues ? dues.status : 'Belum Tercatat',
        dues ? dues.period : '-',
        stats ? `${stats.polls}/${stats.aspirations}/${stats.events}` : '0/0/0',
      ];
    });
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(csvEscapeCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data-anggota-spm-${getTodayIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNoticeMsg(`Berhasil mengekspor ${filteredUsers.length} data anggota ke file CSV.`);
  };

  const handleConfirmBulkDeleteUsers = async () => {
    if (selectedUserIds.length === 0) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const res = await api.adminBulkDeleteUsers(selectedUserIds);
      const deletedSet = new Set(res.deletedIds);
      if (detailUser && deletedSet.has(detailUser.id)) {
        setDetailUser(null);
      }
      setSelectedUserIds([]);
      setBulkDeleteConfirmOpen(false);
      setNoticeMsg(
        res.skippedSelf
          ? `${res.deletedCount} akun anggota berhasil dihapus permanen (akun Anda sendiri tidak ikut dihapus).`
          : `${res.deletedCount} akun anggota berhasil dihapus permanen dari sistem.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus anggota secara massal.');
    } finally {
      setBusy(false);
    }
  };

  const resetOfficerForm = () => {
    setEditingOfficerId(null);
    setOSelectedMemberId('');
    setOMemberSearch('');
    setOName('');
    setOPos('Kepala Bidang');
    setODiv('');
    setODeptId('');
    setOEmail('');
    setOPeriod(data.settings?.activePeriod || '2026-2029');
    setOIsCurrent(true);
    setOOrderIndex(OFFICER_POSITION_DEFAULTS['Kepala Bidang'].defaultOrder);
    setOOrderTouched(false);
    setOPhotoUrl('');
    setOPhotoPreviewError(false);
    setOResp('');
  };

  const handleSelectMemberForOfficer = (memberId: string) => {
    setOSelectedMemberId(memberId);
    if (!memberId) {
      setOName('');
      return;
    }
    const member = memberByIdMap.get(memberId);
    if (!member) return;
    setOName(member.name || '');
    setOEmail(member.email || '');
    if (member.departmentId && departmentsList.some((d) => d.id === member.departmentId)) {
      setODeptId(member.departmentId);
      const dept = departmentMap.get(member.departmentId);
      if (dept && !oDiv.trim()) {
        setODiv(`Bidang ${dept.name}`);
      }
    }
    if (member.avatarUrl) {
      setOPhotoUrl(member.avatarUrl);
      setOPhotoPreviewError(false);
    }
  };

  const handleOfficerPosChange = (nextPos: OrgOfficer['position']) => {
    setOPos(nextPos);
    if (!oOrderTouched && !editingOfficerId) {
      setOOrderIndex(OFFICER_POSITION_DEFAULTS[nextPos].defaultOrder);
    }
  };

  const handleApplyOfficerDutyTemplate = () => {
    setOResp(OFFICER_POSITION_DEFAULTS[oPos].defaultResponsibilities);
  };

  const openEditOfficer = (off: OrgOfficer) => {
    const matchedMember = resolveOfficerMember(off);
    setEditingOfficerId(off.id);
    setOSelectedMemberId(matchedMember?.id || '');
    setOMemberSearch('');
    setOName(matchedMember?.name || off.name || '');
    setOPos(off.position);
    setODiv(off.division || '');
    setODeptId(off.departmentId || matchedMember?.departmentId || '');
    setOEmail(off.email || matchedMember?.email || '');
    setOPeriod(off.period || data.settings?.activePeriod || '2026-2029');
    setOIsCurrent(typeof off.isCurrent === 'boolean' ? off.isCurrent : true);
    setOOrderIndex(Number.isFinite(off.orderIndex) && off.orderIndex >= 1 ? off.orderIndex : 1);
    setOOrderTouched(true);
    setOPhotoUrl(off.photoUrl || matchedMember?.avatarUrl || '');
    setOPhotoPreviewError(false);
    setOResp(off.responsibilities || '');
    setErrorMsg('');
    setNoticeMsg('');
  };

  const handleCreateOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedMember = oSelectedMemberId ? memberByIdMap.get(oSelectedMemberId) : undefined;
    if (!selectedMember) {
      setErrorMsg('Silakan pilih anggota dari Manajemen Anggota terlebih dahulu.');
      return;
    }
    const cleanName = selectedMember.name.trim();
    if (!cleanName) {
      setErrorMsg('Data nama anggota di Manajemen Anggota tidak boleh kosong.');
      return;
    }
    const normalizedOrder =
      Number.isFinite(Number(oOrderIndex)) && Number(oOrderIndex) >= 1
        ? Math.round(Number(oOrderIndex))
        : OFFICER_POSITION_DEFAULTS[oPos].defaultOrder;

    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const payload = {
        userId: selectedMember.id,
        name: cleanName,
        position: oPos,
        division: oDiv.trim(),
        departmentId: oDeptId.trim() || selectedMember.departmentId || undefined,
        email: oEmail.trim() || selectedMember.email,
        period: oPeriod.trim() || data.settings?.activePeriod || '2026-2029',
        isCurrent: oIsCurrent,
        orderIndex: normalizedOrder,
        photoUrl: oPhotoUrl.trim(),
        responsibilities: oResp.trim(),
      };

      if (editingOfficerId) {
        const res = await api.adminUpdateOfficer(editingOfficerId, payload);
        resetOfficerForm();
        setNoticeMsg(
          `Perubahan data pengurus ${res.officer.name} (${res.officer.position}) berhasil disimpan.`
        );
      } else {
        const res = await api.adminCreateOfficer(payload);
        resetOfficerForm();
        setNoticeMsg(
          `Data pengurus baru ${res.officer.name} (${res.officer.position}) berhasil disimpan.`
        );
      }
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data pengurus.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOfficer = async (id: string) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminDeleteOfficer(id);
      if (editingOfficerId === id) {
        resetOfficerForm();
      }
      setNoticeMsg('Data pengurus berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data pengurus.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'pengurus') {
    const activeOfficersCount = sortedOfficers.filter((o) => o.isCurrent).length;
    const historyOfficersCount = sortedOfficers.length - activeOfficersCount;
    const trimmedPhotoUrl = oPhotoUrl.trim();
    const selectedMemberDept = selectedOfficerMember
      ? departmentMap.get(selectedOfficerMember.departmentId)
      : undefined;

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Pengurus Organisasi</h1>
          <p className="text-sm text-slate-500">
            Kelola susunan pengurus aktif, urutan hierarki struktur, departemen asal, periode, dan riwayat kepengurusan. Seluruh nama pengurus diambil langsung dari Manajemen Anggota.
          </p>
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

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateOfficer}
            className="lg:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingOfficerId ? 'Edit Jabatan Pengurus' : 'Tambah Jabatan Pengurus'}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingOfficerId
                    ? 'Perbarui anggota tertaut, jabatan struktural, periode, dan tanggung jawab pengurus.'
                    : 'Pilih anggota dari Manajemen Anggota untuk ditempatkan pada struktur kepengurusan.'}
                </p>
              </div>
              {editingOfficerId && (
                <button
                  type="button"
                  onClick={resetOfficerForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Batal Edit
                </button>
              )}
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                1. Anggota Tertaut &amp; Struktur Jabatan
              </p>

              <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
                  <UserCheck className="h-3.5 w-3.5" />
                  Pilih Anggota dari Manajemen Anggota <span className="text-red-600">*</span>
                </label>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={oMemberSearch}
                    onChange={(e) => setOMemberSearch(e.target.value)}
                    placeholder="Cari nama anggota, No. KTA, NIK, atau departemen..."
                    className="w-full rounded-lg border border-blue-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-900 focus:outline-hidden"
                  />
                </div>

                <select
                  required
                  value={oSelectedMemberId}
                  onChange={(e) => handleSelectMemberForOfficer(e.target.value)}
                  className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="">-- Pilih anggota dari Manajemen Anggota --</option>
                  {filteredOfficerMemberOptions.map((u) => {
                    const dept = departmentMap.get(u.departmentId);
                    return (
                      <option key={u.id} value={u.id}>
                        {u.memberId} · {u.name} ({dept?.name || 'Tanpa Departemen'} ·{' '}
                        {ROLE_DETAILS[u.role].label})
                      </option>
                    );
                  })}
                </select>

                {selectedOfficerMember ? (
                  <div className="rounded-md border border-blue-200 bg-white px-3 py-2 text-[11px] text-slate-700 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-semibold text-slate-900">
                        {selectedOfficerMember.name}
                      </span>
                      <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-900">
                        {selectedOfficerMember.memberId}
                      </span>
                    </div>
                    <p className="text-slate-500">
                      NIK: <span className="font-mono text-slate-700">{selectedOfficerMember.nik}</span>{' '}
                      · Unit: {selectedMemberDept?.name || '-'} · Status:{' '}
                      <span className="font-semibold capitalize text-slate-700">
                        {selectedOfficerMember.status}
                      </span>
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    {visibleMemberUsers.length === 0
                      ? 'Belum ada anggota di Manajemen Anggota. Tambahkan anggota terlebih dahulu.'
                      : 'Nama pengurus diambil otomatis dari Manajemen Anggota.'}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Nama Lengkap Pengurus <span className="text-red-600">*</span>
                  </label>
                  <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    <Lock className="h-2.5 w-2.5 text-blue-900" />
                    Sinkron Manajemen Anggota
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  required
                  value={selectedOfficerMember?.name || oName}
                  placeholder="Otomatis terisi setelah memilih anggota..."
                  className="w-full cursor-not-allowed rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-800 focus:outline-hidden"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Nama mengikuti data Manajemen Anggota dan ikut diperbarui otomatis jika nama anggota diubah.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Jabatan Struktural <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={oPos}
                    onChange={(e) =>
                      handleOfficerPosChange(e.target.value as OrgOfficer['position'])
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  >
                    {OFFICER_POSITION_OPTIONS.map((posOption) => (
                      <option key={posOption} value={posOption}>
                        {posOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Urutan Tampil
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    required
                    value={oOrderIndex}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setOOrderTouched(true);
                      setOOrderIndex(
                        Number.isFinite(val) ? Math.max(1, Math.min(999, Math.round(val))) : 1
                      );
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Bidang / Divisi (Opsional)
                </label>
                <input
                  type="text"
                  list="officer-division-suggestions"
                  value={oDiv}
                  onChange={(e) => setODiv(e.target.value)}
                  placeholder="Contoh: Bidang Advokasi & Hukum"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
                <datalist id="officer-division-suggestions">
                  {DIVISION_SUGGESTIONS.map((divName) => (
                    <option key={divName} value={divName} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Asal Departemen / Unit Kerja (Opsional)
                </label>
                <select
                  value={oDeptId}
                  onChange={(e) => setODeptId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="">-- Tidak terikat departemen tertentu --</option>
                  {departmentsList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code ? `${d.code} · ` : ''}
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                2. Kontak, Periode &amp; Status Kepengurusan
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Email Pengurus
                  </label>
                  <input
                    type="email"
                    value={oEmail}
                    onChange={(e) => setOEmail(e.target.value)}
                    placeholder="pengurus@spmfarmasi.or.id"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Periode Kepengurusan
                  </label>
                  <input
                    type="text"
                    required
                    value={oPeriod}
                    onChange={(e) => setOPeriod(e.target.value)}
                    placeholder={data.settings?.activePeriod || '2026-2029'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={oIsCurrent}
                  onChange={(e) => setOIsCurrent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span>
                  <span className="block font-semibold text-slate-900">
                    Pengurus Aktif Periode Berjalan
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Hilangkan centang untuk menandai sebagai arsip riwayat/demisioner periode sebelumnya.
                  </span>
                </span>
              </label>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                3. Foto Profil &amp; Uraian Tugas
              </p>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Foto Profil Pengurus (Opsional)
                </label>

                {photoMediaAssets.length > 0 && (
                  <select
                    value={photoMediaAssets.some((m) => m.url === oPhotoUrl) ? oPhotoUrl : ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        setOPhotoUrl(e.target.value);
                        setOPhotoPreviewError(false);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="">-- Pilih dari Galeri Media SPM (opsional) --</option>
                    {photoMediaAssets.map((asset) => (
                      <option key={asset.id} value={asset.url}>
                        {asset.name}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-2.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {safeImageUrl(trimmedPhotoUrl) && !oPhotoPreviewError ? (
                      <img
                        src={safeImageUrl(trimmedPhotoUrl)}
                        alt={oName || 'Pratinjau foto pengurus'}
                        onError={() => setOPhotoPreviewError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Image className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                  <input
                    type="text"
                    value={oPhotoUrl}
                    onChange={(e) => {
                      setOPhotoUrl(e.target.value);
                      setOPhotoPreviewError(false);
                    }}
                    placeholder="https://... atau /assets/..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                  {trimmedPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setOPhotoUrl('');
                        setOPhotoPreviewError(false);
                      }}
                      title="Hapus URL foto"
                      className="rounded-lg border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {oPhotoPreviewError && trimmedPhotoUrl && (
                  <p className="text-[11px] text-amber-700">
                    Pratinjau foto gagal dimuat. Pastikan tautan gambar dapat diakses publik.
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Deskripsi Tugas &amp; Tanggung Jawab
                  </label>
                  <button
                    type="button"
                    onClick={handleApplyOfficerDutyTemplate}
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-900 hover:bg-blue-100"
                  >
                    <Wand2 className="h-3 w-3" />
                    Isi Template Tugas
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={oResp}
                  onChange={(e) => setOResp(e.target.value)}
                  placeholder="Jelaskan tugas pokok, fungsi koordinasi, dan wewenang jabatan..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                {editingOfficerId ? 'Simpan Perubahan' : 'Simpan Pengurus'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={resetOfficerForm}
                title="Reset formulir pengurus"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 overflow-hidden rounded-xl border border-slate-200 bg-white self-start">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Daftar Struktur Kepengurusan</h3>
                <p className="text-xs text-slate-500">
                  Seluruh nama pengurus tersinkronisasi langsung dengan data Manajemen Anggota dan diurutkan berdasarkan status aktif lalu hierarki tampil.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium">
                <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                  {activeOfficersCount} Aktif
                </span>
                <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-slate-600">
                  {historyOfficersCount} Riwayat
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Urutan &amp; Pengurus</th>
                    <th className="px-4 py-3">Jabatan &amp; Departemen</th>
                    <th className="px-4 py-3">Periode &amp; Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedOfficers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                        Belum ada data pengurus yang terdaftar.
                      </td>
                    </tr>
                  ) : (
                    sortedOfficers.map((off) => {
                      const linkedMember = resolveOfficerMember(off);
                      const displayName = linkedMember?.name || off.name;
                      const displayMemberId = linkedMember?.memberId || off.memberId;
                      const deptIdResolved = off.departmentId || linkedMember?.departmentId;
                      const dept = deptIdResolved ? departmentMap.get(deptIdResolved) : undefined;
                      const isEditingRow = editingOfficerId === off.id;
                      const initials = (displayName || 'P')
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part[0]?.toUpperCase() || '')
                        .join('');
                      return (
                        <tr
                          key={off.id}
                          className={isEditingRow ? 'bg-blue-50/50' : 'hover:bg-slate-50/60'}
                        >
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-start gap-2.5">
                              <span className="mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[11px] font-semibold text-slate-700">
                                #{off.orderIndex ?? '-'}
                              </span>
                              {safeImageUrl(off.photoUrl) ? (
                                <img
                                  src={safeImageUrl(off.photoUrl)}
                                  alt={displayName}
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                                />
                              ) : (
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-xs font-bold text-blue-900">
                                  {initials || 'P'}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">{displayName}</p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  {displayMemberId && (
                                    <span className="rounded border border-blue-100 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-900">
                                      {displayMemberId}
                                    </span>
                                  )}
                                  <span className="text-xs text-slate-500">{off.email}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top text-xs">
                            <p className="font-semibold text-blue-900">{off.position}</p>
                            {off.division && <p className="text-slate-600">{off.division}</p>}
                            {dept && (
                              <p className="mt-1 inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-700">
                                <Building2 className="h-3 w-3 text-slate-500" />
                                {dept.name}
                              </p>
                            )}
                            {off.responsibilities && (
                              <p className="mt-1 line-clamp-2 max-w-xs text-[11px] text-slate-500">
                                {off.responsibilities}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top text-xs">
                            <p className="font-mono font-medium text-slate-700">{off.period}</p>
                            <span
                              className={`mt-1 inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${
                                off.isCurrent
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-slate-100 text-slate-600'
                              }`}
                            >
                              {off.isCurrent ? 'Aktif' : 'Riwayat'}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditOfficer(off)}
                                className="inline-flex items-center gap-1 rounded border border-blue-200 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-50"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteOfficer(off.id)}
                                className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ANGGOTA & PENGGUNA (RBAC)
  const activeAdvancedFilterCount =
    (deptCategoryFilter !== 'all' ? 1 : 0) +
    (deptFilter !== 'all' ? 1 : 0) +
    (shiftFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (mode === 'anggota' && duesFilter !== 'all' ? 1 : 0) +
    (mode === 'pengguna' && roleFilter !== 'all' ? 1 : 0) +
    (joinDateFrom !== '' || joinDateTo !== '' ? 1 : 0);

  const hasActiveFilter = search.trim() !== '' || activeAdvancedFilterCount > 0;

  const resetFilters = () => {
    setSearch('');
    setDeptCategoryFilter('all');
    setDeptFilter('all');
    setStatusFilter('all');
    setShiftFilter('all');
    setDuesFilter('all');
    setRoleFilter('all');
    setJoinDateFrom('');
    setJoinDateTo('');
  };

  const handleDeptCategoryChange = (nextCategory: 'all' | Department['category']) => {
    setDeptCategoryFilter(nextCategory);
    if (nextCategory !== 'all' && deptFilter !== 'all') {
      const currentDept = departmentMap.get(deptFilter);
      if (!currentDept || currentDept.category !== nextCategory) {
        setDeptFilter('all');
      }
    }
  };

  const allVisibleSelected =
    filteredUsers.length > 0 && visibleSelectedCount === filteredUsers.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < filteredUsers.length;

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredUsers.map((u) => u.id));
      setSelectedUserIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedUserIds((prev) => {
        const next = new Set(prev);
        for (const u of filteredUsers) {
          next.add(u.id);
        }
        return Array.from(next);
      });
    }
  };

  const toggleSelectUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const detailUserLogs = detailUser
    ? loginLogsList.filter((log) => log.userId === detailUser.id).slice(0, 5)
    : [];
  const detailUserStats = detailUser
    ? participationStatsByUserId.get(detailUser.id) || {
        aspirations: 0,
        complaints: 0,
        polls: 0,
        events: 0,
        dues: 0,
      }
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === 'anggota'
              ? 'Manajemen Anggota Serikat Pekerja'
              : 'Manajemen Pengguna & Hak Akses (RBAC)'}
          </h1>
          <p className="text-sm text-slate-500">
            {mode === 'anggota'
              ? 'Kelola verifikasi otomatis, sebaran shift & departemen, status iuran bulanan, dan detail lengkap anggota.'
              : 'Seluruh anggota yang terdaftar di SPM otomatis tercatat di sini. Kelola detail akun, peran RBAC, reset kata sandi, dan hapus akun.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {mode === 'anggota' && (
            <button
              type="button"
              disabled={busy || filteredUsers.length === 0}
              onClick={handleExportFilteredCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV ({filteredUsers.length})
            </button>
          )}
          {mode === 'pengguna' && (
            <button
              type="button"
              onClick={() => setShowRbacMatrix((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                showRbacMatrix
                  ? 'border-blue-900 bg-blue-50 text-blue-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              {showRbacMatrix ? 'Tutup Matriks Hak Akses' : 'Matriks Hak Akses'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddUser(!showAddUser)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
          >
            <Plus className="h-4 w-4" />
            {mode === 'pengguna' ? 'Tambah Akun Pengguna' : 'Tambah Anggota'}
          </button>
        </div>
      </div>

      {mode === 'anggota' && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`rounded-xl border p-4 text-left transition-colors ${
                statusFilter === 'all'
                  ? 'border-blue-900 bg-blue-50/50'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-medium text-slate-500">Total Anggota Tercatat</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {statusSummary.total}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                +{memberAutomationStats.joinedThisMonthCount} bergabung bulan ini
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'aktif' ? 'all' : 'aktif'))}
              className={`rounded-xl border p-4 text-left transition-colors ${
                statusFilter === 'aktif'
                  ? 'border-emerald-600 bg-emerald-50/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-medium text-emerald-700">Anggota Aktif</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {statusSummary.aktif}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {statusSummary.aktifPct}% · {memberAutomationStats.activeDeptCount} departemen
              </p>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
              className={`rounded-xl border p-4 text-left transition-colors ${
                statusFilter === 'pending'
                  ? 'border-amber-600 bg-amber-50/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-medium text-amber-700">Menunggu Verifikasi</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {statusSummary.pending}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {statusSummary.pending > 0
                  ? 'Klik untuk filter atau verifikasi otomatis'
                  : 'Semua pendaftar sudah aktif'}
              </p>
            </button>

            <div className="rounded-xl border border-slate-200 bg-white p-4 text-left">
              <p className="text-xs font-medium text-slate-500">Iuran ({currentPeriodLabel})</p>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-900 tabular-nums">
                {memberAutomationStats.duesRecordedThisMonthCount}/{statusSummary.aktif}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {memberAutomationStats.duesPaidThisMonthCount} lunas ·{' '}
                {memberAutomationStats.missingDuesCount} belum tercatat
              </p>
            </div>
          </div>

          {/* Pusat Otomatisasi & Sinkronisasi Cepat */}
          <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/40 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-900" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Otomatisasi &amp; Sinkronisasi Anggota
                </p>
                <p className="text-[11px] text-slate-600">
                  Jalankan verifikasi pendaftar pending, pembuatan tagihan iuran {currentPeriodLabel}, atau kelengkapan username secara otomatis dalam 1 klik.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || memberAutomationStats.pendingCount === 0}
                onClick={() => handleAutoSync('verify_pending')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Verifikasi Pending ({memberAutomationStats.pendingCount})
              </button>

              <button
                type="button"
                disabled={busy || memberAutomationStats.missingDuesCount === 0}
                onClick={() => handleAutoSync('generate_dues')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Buat Iuran Bulan Ini ({memberAutomationStats.missingDuesCount})
              </button>

              <button
                type="button"
                disabled={busy || memberAutomationStats.missingUsernameCount === 0}
                onClick={() => handleAutoSync('fill_usernames')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Auto Username ({memberAutomationStats.missingUsernameCount})
              </button>

              <button
                type="button"
                disabled={
                  busy ||
                  (memberAutomationStats.pendingCount === 0 &&
                    memberAutomationStats.missingDuesCount === 0 &&
                    memberAutomationStats.missingUsernameCount === 0)
                }
                onClick={() => handleAutoSync('sync_all')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sinkronkan Semua
              </button>
            </div>
          </div>

          {pendingApplicantUsers.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Permintaan Registrasi Anggota Baru ({pendingApplicantUsers.length})
                    </h3>
                    <p className="text-xs text-slate-600">
                      Pendaftar berikut belum dapat login ke program sebelum disetujui oleh Pengurus SPM. Pilih{' '}
                      <strong>Terima Anggota</strong> atau <strong>Tolak</strong>.
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-amber-200/70 rounded-lg border border-amber-200 bg-white">
                {pendingApplicantUsers.map((applicant) => {
                  const dept = departmentMap.get(applicant.departmentId);
                  const isReviewing = reviewingUserId === applicant.id;
                  const isConfirmingReject = confirmRejectUserId === applicant.id;
                  return (
                    <div
                      key={applicant.id}
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">{applicant.name}</p>
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            @{applicant.username || '-'}
                          </span>
                          <span className="rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-900">
                            {applicant.memberId}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          NIK: <span className="font-mono">{applicant.nik}</span> · {dept?.name || '-'} ·{' '}
                          {applicant.positionTitle || '-'} ({applicant.shift})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {applicant.email}
                          {applicant.phone && applicant.phone !== '-' ? ` · WA ${applicant.phone}` : ''} · Diajukan{' '}
                          <span className="font-mono">{applicant.joinDate || '-'}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy || isReviewing}
                          onClick={() => handleReviewRegistration(applicant, 'approve')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          {isReviewing ? 'Memproses...' : 'Terima Anggota'}
                        </button>

                        {isConfirmingReject ? (
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                            <button
                              type="button"
                              disabled={busy || isReviewing}
                              onClick={() => handleReviewRegistration(applicant, 'reject')}
                              className="rounded-md bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                            >
                              Konfirmasi Tolak
                            </button>
                            <button
                              type="button"
                              disabled={isReviewing}
                              onClick={() => setConfirmRejectUserId(null)}
                              className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || isReviewing}
                            onClick={() => setConfirmRejectUserId(applicant.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Tolak
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {mode === 'pengguna' && (
        <>
          {/* Ringkasan Peran & Pencatatan Anggota Terdaftar */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`rounded-xl border p-4 text-left transition-colors ${
                roleFilter === 'all'
                  ? 'border-blue-900 bg-blue-50/50'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-medium text-slate-500">Total Akun Terdaftar</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {statusSummary.total}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Semua anggota SPM tercatat</p>
            </button>

            <button
              type="button"
              onClick={() => setRoleFilter((prev) => (prev === 'admin' ? 'all' : 'admin'))}
              className={`rounded-xl border p-4 text-left transition-colors ${
                roleFilter === 'admin'
                  ? 'border-purple-600 bg-purple-50/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-medium text-purple-700">Administrator</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {statusSummary.roleAdmin}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Akses penuh sistem & RBAC</p>
            </button>

            <button
              type="button"
              onClick={() => setRoleFilter((prev) => (prev === 'pengurus' ? 'all' : 'pengurus'))}
              className={`rounded-xl border p-4 text-left transition-colors ${
                roleFilter === 'pengurus'
                  ? 'border-blue-700 bg-blue-50/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-medium text-blue-800">Pengurus</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {statusSummary.rolePengurus}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Operasional, advokasi & konten</p>
            </button>

            <button
              type="button"
              onClick={() => setRoleFilter((prev) => (prev === 'anggota' ? 'all' : 'anggota'))}
              className={`rounded-xl border p-4 text-left transition-colors ${
                roleFilter === 'anggota'
                  ? 'border-slate-700 bg-slate-100/80'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-medium text-slate-600">Anggota Biasa</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {statusSummary.roleAnggota}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Portal anggota, KTA & voting</p>
            </button>
          </div>

          {showRbacMatrix && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-blue-900" />
                  <h2 className="text-xs font-bold text-slate-900">
                    Matriks Hak Akses Berbasis Peran (Role-Based Access Control)
                  </h2>
                </div>
                {currentUser.role !== 'admin' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                    <Lock className="h-3 w-3" />
                    Perubahan peran, reset sandi & hapus akun khusus Administrator
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-white text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Modul / Kewenangan Sistem</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Anggota</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Pengurus</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Administrator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {RBAC_MATRIX_ROWS.map((row) => (
                      <tr key={row.feature}>
                        <td className="px-4 py-2.5 font-medium text-slate-800">{row.feature}</td>
                        <td className="px-4 py-2.5 text-center">
                          {row.anggota ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Izinkan
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {row.pengurus ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-blue-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Izinkan
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {row.admin ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-purple-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Penuh
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800">
            Ringkasan Status Keanggotaan
          </span>
          <span className="text-xs text-slate-500">
            Total <strong className="font-semibold text-slate-900">{statusSummary.total}</strong> anggota
          </span>
        </div>

        <svg
          viewBox="0 0 1000 10"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Distribusi status anggota: ${statusSummary.aktif} aktif, ${statusSummary.pending} pending, ${statusSummary.nonaktif} nonaktif`}
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        >
          {statusSummary.total > 0 && (
            <>
              {statusSummary.aktifWidth > 0 && (
                <rect
                  x={0}
                  y={0}
                  width={statusSummary.aktifWidth}
                  height={10}
                  className="fill-emerald-500 transition-all duration-300"
                />
              )}
              {statusSummary.pendingWidth > 0 && (
                <rect
                  x={statusSummary.aktifWidth}
                  y={0}
                  width={statusSummary.pendingWidth}
                  height={10}
                  className="fill-amber-400 transition-all duration-300"
                />
              )}
              {statusSummary.nonaktifWidth > 0 && (
                <rect
                  x={statusSummary.aktifWidth + statusSummary.pendingWidth}
                  y={0}
                  width={statusSummary.nonaktifWidth}
                  height={10}
                  className="fill-red-500 transition-all duration-300"
                />
              )}
            </>
          )}
        </svg>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'aktif' ? 'all' : 'aktif'))}
            className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors ${
              statusFilter === 'aktif'
                ? 'bg-emerald-50 font-semibold text-emerald-800'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Aktif:</span>
            <strong className="font-semibold text-slate-900">{statusSummary.aktif}</strong>
            <span className="text-slate-400">({statusSummary.aktifPct}%)</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))}
            className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors ${
              statusFilter === 'pending'
                ? 'bg-amber-50 font-semibold text-amber-800'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span>Pending:</span>
            <strong className="font-semibold text-slate-900">{statusSummary.pending}</strong>
            <span className="text-slate-400">({statusSummary.pendingPct}%)</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'nonaktif' ? 'all' : 'nonaktif'))}
            className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors ${
              statusFilter === 'nonaktif'
                ? 'bg-red-50 font-semibold text-red-800'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-red-500" />
            <span>Nonaktif:</span>
            <strong className="font-semibold text-slate-900">{statusSummary.nonaktif}</strong>
            <span className="text-slate-400">({statusSummary.nonaktifPct}%)</span>
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
            <Clock className="h-3 w-3" />
            Sebaran Shift:
          </span>
          {SHIFT_OPTIONS.map((shiftOpt) => {
            const active = shiftFilter === shiftOpt;
            return (
              <button
                key={shiftOpt}
                type="button"
                onClick={() => setShiftFilter((prev) => (prev === shiftOpt ? 'all' : shiftOpt))}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 transition-colors ${
                  active
                    ? 'border-blue-900 bg-blue-50 font-semibold text-blue-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{shiftOpt}</span>
                <strong className="font-mono text-slate-900">
                  {memberAutomationStats.shiftCounts[shiftOpt]}
                </strong>
              </button>
            );
          })}
        </div>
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

      {showAddUser && (
        <form
          onSubmit={handleCreateUser}
          className="space-y-5 rounded-xl border border-blue-200 bg-white p-6"
        >
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {mode === 'pengguna' ? 'Tambah Akun Pengguna Baru' : 'Tambah Anggota Baru'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-900">
                  KTA Berikutnya: {uMemberId.trim().toUpperCase() || nextPredictedMemberId}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Nomor KTA, username login, saran email, jabatan, dan shift kerja disesuaikan secara otomatis saat Anda mengisi data.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={uAutoMode}
                  onChange={(e) => setUAutoMode(e.target.checked)}
                />
                <Sparkles className="h-3.5 w-3.5 text-blue-800" />
                Isi Otomatis
              </label>
              <button
                type="button"
                onClick={handleAutoCompleteFields}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Lengkapi Otomatis
              </button>
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                aria-label="Tutup formulir tambah anggota"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bagian 1: Identitas & Kredensial Anggota */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Identitas Karyawan &amp; Nomor KTA
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nama Lengkap <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => handleAddNameChange(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    NIK Karyawan <span className="text-red-600">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setUNik(buildUniqueNik(usersList))}
                    className="text-[11px] font-semibold text-blue-900 hover:underline"
                  >
                    Auto NIK
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={uNik}
                  onChange={(e) => setUNik(e.target.value)}
                  placeholder="Contoh: FRM-260125"
                  className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-hidden ${
                    addFormConflicts.nikExists
                      ? 'border-red-400 bg-red-50/40 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-900'
                  }`}
                />
                {addFormConflicts.nikExists && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    NIK ini sudah terdaftar pada anggota lain.
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    No. KTA (Otomatis)
                  </label>
                  {uMemberId.trim() && (
                    <button
                      type="button"
                      onClick={() => setUMemberId('')}
                      className="text-[11px] font-semibold text-blue-900 hover:underline"
                    >
                      Gunakan Auto
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={uMemberId}
                  onChange={(e) => setUMemberId(e.target.value)}
                  placeholder={`Otomatis: ${nextPredictedMemberId}`}
                  className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-hidden ${
                    addFormConflicts.memberIdExists
                      ? 'border-red-400 bg-red-50/40 focus:border-red-600'
                      : 'border-slate-300 bg-slate-50/60 focus:border-blue-900'
                  }`}
                />
                {addFormConflicts.memberIdExists ? (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    No. KTA ini sudah digunakan anggota lain.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Kosongkan untuk penomoran berurutan otomatis ({nextPredictedMemberId}).
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Alamat Email <span className="text-red-600">*</span>
                  </label>
                  {uName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setUEmail(buildUniqueEmailFromName(uName, usersList));
                        setUEmailTouched(false);
                      }}
                      className="text-[11px] font-semibold text-blue-900 hover:underline"
                    >
                      Saran Email
                    </button>
                  )}
                </div>
                <input
                  type="email"
                  required
                  value={uEmail}
                  onChange={(e) => {
                    setUEmail(e.target.value);
                    setUEmailTouched(true);
                  }}
                  placeholder="nama.anggota@spmfarmasi.or.id"
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-hidden ${
                    addFormConflicts.emailExists
                      ? 'border-red-400 bg-red-50/40 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-900'
                  }`}
                />
                {addFormConflicts.emailExists && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    Email ini sudah digunakan akun lain.
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Username Login (Wajib · Untuk Masuk Program)
                  </label>
                  {uName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setUUsername(buildUniqueUsernameFromName(uName, usersList));
                        setUUsernameTouched(false);
                      }}
                      className="text-[11px] font-semibold text-blue-900 hover:underline"
                    >
                      Reset Auto
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={uUsername}
                  onChange={(e) => {
                    setUUsername(e.target.value);
                    setUUsernameTouched(true);
                  }}
                  placeholder="Dibuat otomatis dari nama lengkap"
                  className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-hidden ${
                    addFormConflicts.usernameExists
                      ? 'border-red-400 bg-red-50/40 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-900'
                  }`}
                />
                {addFormConflicts.usernameExists && (
                  <p className="mt-1 text-[11px] font-medium text-red-600">
                    Username sudah dipakai atau tidak diizinkan.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  No. Telepon / WhatsApp
                </label>
                <input
                  type="tel"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  placeholder="Contoh: 0812-3456-7890"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Bagian 2: Penempatan Unit Kerja & Shift */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              2. Penempatan Unit Kerja &amp; Jadwal Shift
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Departemen / Unit Kerja <span className="text-red-600">*</span>
                </label>
                <select
                  value={uDept}
                  onChange={(e) => handleAddDeptChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  {departmentsList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name} ({d.category})
                    </option>
                  ))}
                </select>
                {selectedAddDept && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Koordinator: <strong className="text-slate-700">{selectedAddDept.coordinatorName}</strong> · Shift otomatis: {suggestShiftForDepartment(selectedAddDept)}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Jabatan / Posisi
                </label>
                <input
                  type="text"
                  list="spm-position-suggestions"
                  value={uPos}
                  onChange={(e) => {
                    setUPos(e.target.value);
                    setUPosTouched(true);
                  }}
                  placeholder="Contoh: Operator Produksi"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
                <datalist id="spm-position-suggestions">
                  {POSITION_SUGGESTIONS.map((pos) => (
                    <option key={pos} value={pos} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Shift Kerja
                </label>
                <select
                  value={uShift}
                  onChange={(e) => {
                    setUShift(e.target.value as PublicUser['shift']);
                    setUShiftTouched(true);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  {SHIFT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Bagian 3: Hak Akses, Keamanan & Otomatisasi */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              3. Status, Hak Akses &amp; Keamanan Akun
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tanggal Bergabung
                </label>
                <input
                  type="date"
                  value={uJoinDate}
                  onChange={(e) => setUJoinDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Status Keanggotaan
                </label>
                <select
                  value={uStatus}
                  onChange={(e) => setUStatus(e.target.value as PublicUser['status'])}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="aktif">Aktif</option>
                  <option value="pending">Pending Verifikasi</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>

              {currentUser.role === 'admin' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Peran Hak Akses (RBAC)
                  </label>
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="anggota">Anggota</option>
                    <option value="pengurus">Pengurus</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              )}

              <div className={currentUser.role === 'admin' ? '' : 'sm:col-span-2'}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Kata Sandi Awal
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setUPassword(generateReadablePassword());
                      setUShowPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Acak Sandi
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={uShowPassword ? 'text' : 'password'}
                    value={uPassword}
                    onChange={(e) => setUPassword(e.target.value)}
                    placeholder="Kosong = dibuat acak otomatis (min. 8)"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-9 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setUShowPassword((prev) => !prev)}
                    aria-label={uShowPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    {uShowPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Tindakan Otomatis Saat Anggota Disimpan
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={uCreateInitialDues && uStatus !== 'nonaktif'}
                    disabled={uStatus === 'nonaktif'}
                    onChange={(e) => setUCreateInitialDues(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Catat iuran bulan berjalan otomatis (
                    <strong className="font-mono">
                      Rp {(data.settings?.monthlyDuesAmount ?? 25000).toLocaleString('id-ID')}
                    </strong>{' '}
                    · Payroll)
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={uSendWelcomeNotif}
                    onChange={(e) => setUSendWelcomeNotif(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Kirim notifikasi selamat datang &amp; No. KTA ke Portal Anggota</span>
                </label>

                {currentUser.role === 'admin' && uRole === 'pengurus' && (
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-2 text-xs text-blue-900">
                    <input
                      type="checkbox"
                      checked={uSyncOfficer}
                      onChange={(e) => setUSyncOfficer(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>Daftarkan otomatis ke daftar Manajemen Pengurus</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-slate-500">
              Ringkasan: <strong className="font-mono text-slate-700">{uMemberId.trim().toUpperCase() || nextPredictedMemberId}</strong>
              {uUsername.trim() ? ` · @${uUsername.trim().toLowerCase()}` : ''} · {selectedAddDept?.name || '-'} · {uShift}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => resetAddUserForm(true)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Reset Form
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowAddUser(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {busy ? 'Menyimpan...' : 'Simpan Anggota'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'pengguna'
                  ? 'Cari nama, email, username, NIK, No. KTA, atau jabatan...'
                  : 'Cari nama, email, username, NIK, No. KTA, departemen, atau no. HP...'
              }
              aria-label="Cari anggota secara real-time"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm focus:border-blue-900 focus:outline-hidden"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Hapus kata kunci pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'pengguna' && (
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                aria-label="Filter berdasarkan peran hak akses"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              >
                <option value="all">Semua Peran</option>
                <option value="admin">Administrator</option>
                <option value="pengurus">Pengurus</option>
                <option value="anggota">Anggota</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((prev) => !prev)}
              aria-expanded={showAdvancedFilters}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                showAdvancedFilters || activeAdvancedFilterCount > 0
                  ? 'border-blue-900 bg-blue-50 text-blue-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filter Lanjutan</span>
              {activeAdvancedFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-900 px-1 text-[10px] font-bold text-white">
                  {activeAdvancedFilterCount}
                </span>
              )}
              {showAdvancedFilters ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'memberId' | 'name' | 'department')
              }
              aria-label="Urutkan daftar anggota"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-900 focus:outline-hidden"
            >
              <option value="newest">Urut: Terbaru</option>
              <option value="memberId">Urut: No. KTA</option>
              <option value="name">Urut: Nama A-Z</option>
              <option value="department">Urut: Departemen</option>
            </select>
          </div>
        </div>

        {showAdvancedFilters && (
          <div className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Filter Lanjutan {mode === 'anggota' ? 'Anggota' : 'Pengguna'}
                </p>
                <p className="text-[11px] text-slate-500">
                  Kombinasikan filter departemen, shift kerja, status keaktifan anggota, status iuran, dan tanggal bergabung.
                </p>
              </div>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Semua Filter
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Building2 className="h-3 w-3 text-slate-400" />
                  Departemen
                </label>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  aria-label="Filter berdasarkan departemen"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="all">
                    Semua Departemen ({visibleMemberUsers.length})
                  </option>
                  {filteredDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code ? `${d.code} · ` : ''}
                      {d.name} ({memberCountByDeptId.get(d.id) || 0})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Clock className="h-3 w-3 text-slate-400" />
                  Shift Kerja
                </label>
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value as 'all' | PublicUser['shift'])}
                  aria-label="Filter berdasarkan shift kerja"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="all">Semua Shift Kerja ({visibleMemberUsers.length})</option>
                  {SHIFT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s} ({memberAutomationStats.shiftCounts[s]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <UserCheck className="h-3 w-3 text-slate-400" />
                  Status Keaktifan Anggota
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'aktif' | 'pending' | 'nonaktif')
                  }
                  aria-label="Filter berdasarkan status keaktifan anggota"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="all">Semua Status ({statusSummary.total})</option>
                  <option value="aktif">Aktif ({statusSummary.aktif})</option>
                  <option value="pending">Pending Verifikasi ({statusSummary.pending})</option>
                  <option value="nonaktif">Nonaktif ({statusSummary.nonaktif})</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Kategori Unit Kerja
                </label>
                <select
                  value={deptCategoryFilter}
                  onChange={(e) =>
                    handleDeptCategoryChange(e.target.value as 'all' | Department['category'])
                  }
                  aria-label="Filter berdasarkan kategori unit kerja"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="all">Semua Kategori Unit</option>
                  {DEPARTMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mode === 'anggota' && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Status Iuran ({currentPeriodLabel})
                  </label>
                  <select
                    value={duesFilter}
                    onChange={(e) =>
                      setDuesFilter(
                        e.target.value as
                          | 'all'
                          | 'Lunas'
                          | 'Menunggu Verifikasi'
                          | 'Tertunggak'
                          | 'Belum Tercatat'
                      )
                    }
                    aria-label="Filter berdasarkan status iuran anggota"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="all">Semua Status Iuran</option>
                    <option value="Lunas">Lunas</option>
                    <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                    <option value="Tertunggak">Tertunggak</option>
                    <option value="Belum Tercatat">Belum Tercatat</option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Calendar className="h-3 w-3 text-slate-400" />
                  Tgl Bergabung Dari
                </label>
                <input
                  type="date"
                  value={joinDateFrom}
                  max={joinDateTo || undefined}
                  onChange={(e) => setJoinDateFrom(e.target.value)}
                  aria-label="Tanggal bergabung mulai dari"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Calendar className="h-3 w-3 text-slate-400" />
                  Tgl Bergabung Sampai
                </label>
                <input
                  type="date"
                  value={joinDateTo}
                  min={joinDateFrom || undefined}
                  onChange={(e) => setJoinDateTo(e.target.value)}
                  aria-label="Tanggal bergabung sampai dengan"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Filter Cepat Status & Shift */}
            <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-2.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-slate-500">Status Cepat:</span>
                {(
                  [
                    { value: 'all', label: 'Semua', count: statusSummary.total },
                    { value: 'aktif', label: 'Aktif', count: statusSummary.aktif },
                    { value: 'pending', label: 'Pending', count: statusSummary.pending },
                    { value: 'nonaktif', label: 'Nonaktif', count: statusSummary.nonaktif },
                  ] as const
                ).map((item) => {
                  const active = statusFilter === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setStatusFilter(item.value)}
                      className={`rounded-md border px-2 py-0.5 font-medium transition-colors ${
                        active
                          ? 'border-blue-900 bg-blue-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.label} ({item.count})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-slate-500">Shift Cepat:</span>
                <button
                  type="button"
                  onClick={() => setShiftFilter('all')}
                  className={`rounded-md border px-2 py-0.5 font-medium transition-colors ${
                    shiftFilter === 'all'
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Semua
                </button>
                {SHIFT_OPTIONS.map((shiftOpt) => {
                  const active = shiftFilter === shiftOpt;
                  return (
                    <button
                      key={shiftOpt}
                      type="button"
                      onClick={() =>
                        setShiftFilter((prev) => (prev === shiftOpt ? 'all' : shiftOpt))
                      }
                      className={`rounded-md border px-2 py-0.5 font-medium transition-colors ${
                        active
                          ? 'border-blue-900 bg-blue-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {shiftOpt} ({memberAutomationStats.shiftCounts[shiftOpt]})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Menampilkan{' '}
              <strong className="font-semibold text-slate-800">{filteredUsers.length}</strong> dari{' '}
              <strong className="font-semibold text-slate-800">{visibleMemberUsers.length}</strong>{' '}
              {mode === 'pengguna' ? 'pengguna / anggota terdaftar' : 'anggota'}
            </span>

            {deptCategoryFilter !== 'all' && (
              <button
                type="button"
                onClick={() => handleDeptCategoryChange('all')}
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-900 hover:bg-blue-100"
              >
                Unit: {deptCategoryFilter}
                <X className="h-3 w-3" />
              </button>
            )}

            {deptFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setDeptFilter('all')}
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-900 hover:bg-blue-100"
              >
                Departemen: {departmentMap.get(deptFilter)?.name || deptFilter}
                <X className="h-3 w-3" />
              </button>
            )}

            {shiftFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setShiftFilter('all')}
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-900 hover:bg-blue-100"
              >
                Shift: {shiftFilter}
                <X className="h-3 w-3" />
              </button>
            )}

            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
              >
                Status: {statusFilter}
                <X className="h-3 w-3" />
              </button>
            )}

            {mode === 'anggota' && duesFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setDuesFilter('all')}
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-900 hover:bg-blue-100"
              >
                Iuran: {duesFilter}
                <X className="h-3 w-3" />
              </button>
            )}

            {(joinDateFrom || joinDateTo) && (
              <button
                type="button"
                onClick={() => {
                  setJoinDateFrom('');
                  setJoinDateTo('');
                }}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
              >
                Tgl: {joinDateFrom || '...'} s/d {joinDateTo || '...'}
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-blue-900 hover:underline"
            >
              Reset semua filter
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div
          className={`flex flex-col gap-3 border-b px-4 py-3 transition-colors lg:flex-row lg:items-center lg:justify-between ${
            selectedUserIds.length > 0
              ? 'border-blue-200 bg-blue-50/80'
              : 'border-slate-200 bg-slate-50/80'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 text-xs font-semibold ${
                selectedUserIds.length > 0 ? 'text-blue-950' : 'text-slate-600'
              }`}
            >
              <CheckSquare
                className={`h-4 w-4 ${
                  selectedUserIds.length > 0 ? 'text-blue-900' : 'text-slate-400'
                }`}
              />
              <span>
                {selectedUserIds.length > 0
                  ? `${selectedUserIds.length} anggota dipilih`
                  : 'Aksi Massal (pilih baris pada tabel)'}
              </span>
            </div>
            {selectedUserIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedUserIds([])}
                disabled={busy}
                className="text-xs font-medium text-blue-900 hover:underline disabled:opacity-50"
              >
                Batalkan pilihan
              </button>
            ) : (
              filteredUsers.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  disabled={busy}
                  className="text-xs font-medium text-blue-900 hover:underline disabled:opacity-50"
                >
                  Pilih semua ({filteredUsers.length})
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || selectedUserIds.length === 0}
              onClick={() => handleBulkStatusChange('aktif')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Aktifkan Massal
            </button>
            <button
              type="button"
              disabled={busy || selectedUserIds.length === 0}
              onClick={() => handleBulkStatusChange('nonaktif')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
            >
              <UserX className="h-3.5 w-3.5" />
              Nonaktifkan Massal
            </button>

            <div className="hidden h-5 w-px bg-slate-200 sm:block" />

            <div className="flex flex-wrap items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={bulkDepartmentId}
                onChange={(e) => setBulkDepartmentId(e.target.value)}
                disabled={busy || selectedUserIds.length === 0}
                aria-label="Pilih departemen tujuan untuk aksi massal"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
              >
                {departmentsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || selectedUserIds.length === 0 || !bulkDepartmentId}
                onClick={handleBulkAssignDepartment}
                className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                Tetapkan Departemen
              </button>
            </div>

            <div className="hidden h-5 w-px bg-slate-200 sm:block" />

            <div className="flex flex-wrap items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={bulkShift}
                onChange={(e) => setBulkShift(e.target.value as PublicUser['shift'])}
                disabled={busy || selectedUserIds.length === 0}
                aria-label="Pilih shift kerja tujuan untuk aksi massal"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
              >
                {SHIFT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || selectedUserIds.length === 0}
                onClick={handleBulkAssignShift}
                className="rounded-lg border border-blue-900 bg-white px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
              >
                Tetapkan Shift
              </button>
            </div>

            {currentUser.role === 'admin' && (
              <>
                <div className="hidden h-5 w-px bg-slate-200 sm:block" />
                <button
                  type="button"
                  disabled={busy || selectedUserIds.length === 0}
                  onClick={() => setBulkDeleteConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Massal
                </button>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someVisibleSelected;
                    }}
                    onChange={toggleSelectAllVisible}
                    disabled={filteredUsers.length === 0}
                    aria-label="Pilih semua anggota yang ditampilkan"
                    className="h-4 w-4 rounded border-slate-300 accent-blue-900 cursor-pointer disabled:cursor-not-allowed"
                  />
                </th>
                <th className="px-4 py-3">No. KTA / NIK</th>
                <th className="px-4 py-3">Nama, Email &amp; Kontak</th>
                <th className="px-4 py-3">Departemen, Jabatan &amp; Shift</th>
                <th className="px-4 py-3">Bergabung, Iuran &amp; Aktivitas</th>
                <th className="px-4 py-3">
                  {mode === 'pengguna' ? 'Peran & Hak Akses' : 'Peran'}
                </th>
                <th className="px-4 py-3">Status Cepat</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    <p>Tidak ada anggota yang sesuai dengan kriteria pencarian atau filter saat ini.</p>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-2 inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Tampilkan Semua Anggota
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const dept = departmentMap.get(u.departmentId);
                  const isSelected = selectedIdSet.has(u.id);
                  const lastLogin = lastLoginByUserId.get(u.id);
                  const latestDue = latestDuesByUserId.get(u.id);
                  const stats = participationStatsByUserId.get(u.id);
                  const roleInfo = ROLE_DETAILS[u.role] || ROLE_DETAILS.anggota;
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className={isSelected ? 'bg-blue-50/40' : undefined}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectUser(u.id)}
                          aria-label={`Pilih ${u.name}`}
                          className="h-4 w-4 rounded border-slate-300 accent-blue-900 cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        <p className="font-semibold text-blue-900">{u.memberId}</p>
                        <p className="text-slate-500">NIK: {u.nik}</p>
                        {u.username && (
                          <p className="text-[11px] text-slate-400">@{u.username}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-slate-900">{u.name}</p>
                          {isSelf && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              Akun Saya
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{u.email}</p>
                        {u.phone && u.phone !== '-' && (
                          <p className="font-mono text-[11px] text-slate-400">{u.phone}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-800">{dept?.name || '-'}</p>
                        <p className="text-slate-600">
                          {u.positionTitle || '-'} · {u.shift}
                        </p>
                        {stats && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {stats.polls} voting · {stats.aspirations} aspirasi · {stats.events} agenda
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="whitespace-nowrap font-mono text-slate-700">
                          {u.joinDate || '-'}
                        </p>
                        <p className="mt-0.5 text-[11px]">
                          {latestDue ? (
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 font-medium ${
                                latestDue.status === 'Lunas'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : latestDue.status === 'Menunggu Verifikasi'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-red-50 text-red-700'
                              }`}
                            >
                              Iuran {latestDue.period}: {latestDue.status}
                            </span>
                          ) : (
                            <span className="text-slate-400">Iuran belum tercatat</span>
                          )}
                        </p>
                        {lastLogin && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Login: <span className="font-mono">{lastLogin.timestamp}</span>{' '}
                            <span
                              className={
                                lastLogin.status === 'Berhasil'
                                  ? 'font-semibold text-emerald-700'
                                  : 'font-semibold text-red-700'
                              }
                            >
                              ({lastLogin.status})
                            </span>
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {mode === 'pengguna' && currentUser.role === 'admin' ? (
                          <div className="space-y-1">
                            <select
                              value={u.role}
                              disabled={busy || isSelf}
                              onChange={(e) => handleChangeRole(u, e.target.value as UserRole)}
                              aria-label={`Ubah peran hak akses untuk ${u.name}`}
                              className={`rounded-lg border px-2 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-70 ${roleInfo.badgeClass}`}
                            >
                              <option value="anggota">Anggota</option>
                              <option value="pengurus">Pengurus</option>
                              <option value="admin">Administrator</option>
                            </select>
                            <p className="text-[11px] text-slate-500">{roleInfo.shortDesc}</p>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold ${roleInfo.badgeClass}`}
                            >
                              {roleInfo.label}
                            </span>
                            {mode === 'pengguna' && (
                              <p className="text-[11px] text-slate-500">{roleInfo.shortDesc}</p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <select
                          value={u.status}
                          disabled={busy || updatingStatusUserId === u.id}
                          onChange={(e) =>
                            handleQuickStatusChange(u, e.target.value as PublicUser['status'])
                          }
                          aria-label={`Ubah status cepat untuk ${u.name}`}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold capitalize focus:border-blue-900 focus:outline-hidden disabled:cursor-not-allowed disabled:opacity-60 ${
                            u.status === 'aktif'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : u.status === 'pending'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-red-200 bg-red-50 text-red-800'
                          }`}
                        >
                          <option value="aktif">Aktif</option>
                          <option value="pending">Pending</option>
                          <option value="nonaktif" disabled={isSelf}>
                            Nonaktif
                          </option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {mode === 'pengguna' ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetailModal(u)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="h-3 w-3" />
                              Detail
                            </button>
                            {currentUser.role === 'admin' && (
                              <button
                                type="button"
                                disabled={busy || isSelf}
                                title={
                                  isSelf
                                    ? 'Akun Anda sendiri tidak dapat dihapus'
                                    : `Hapus akun ${u.name}`
                                }
                                onClick={() => setDeleteTargetUser(u)}
                                className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
                              >
                                <Trash2 className="h-3 w-3" />
                                Hapus
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetailModal(u)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="h-3 w-3" />
                              Detail
                            </button>
                            <button
                              type="button"
                              disabled={busy || updatingStatusUserId === u.id}
                              onClick={() => handleToggleUserStatus(u)}
                              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
                                u.status === 'aktif'
                                  ? 'border-red-200 text-red-700 hover:bg-red-50'
                                  : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {u.status === 'aktif' ? (
                                <>
                                  <UserX className="h-3 w-3" />
                                  Nonaktifkan
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3 w-3" />
                                  Aktifkan
                                </>
                              )}
                            </button>
                            {currentUser.role === 'admin' && (
                              <button
                                type="button"
                                disabled={busy || isSelf}
                                title={
                                  isSelf
                                    ? 'Akun Anda sendiri tidak dapat dihapus'
                                    : `Hapus anggota ${u.name}`
                                }
                                onClick={() => setDeleteTargetUser(u)}
                                className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
                              >
                                <Trash2 className="h-3 w-3" />
                                Hapus
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail & Edit Akun Pengguna */}
      {detailUser && (
        <div
          onClick={() => !busy && setDetailUser(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-detail-modal-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-blue-900">
                    {detailUser.memberId}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                      ROLE_DETAILS[editRole].badgeClass
                    }`}
                  >
                    {ROLE_DETAILS[editRole].label}
                  </span>
                </div>
                <h2 id="user-detail-modal-title" className="mt-1 text-base font-bold text-slate-900">
                  Detail Akun & Hak Akses — {detailUser.name}
                </h2>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDetailUser(null)}
                aria-label="Tutup modal detail pengguna"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDetailUser} className="space-y-5 p-6">
              {detailUserStats && (
                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-5">
                  <div>
                    <p className="text-[11px] text-slate-500">E-Voting</p>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {detailUserStats.polls}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Aspirasi</p>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {detailUserStats.aspirations}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Pengaduan</p>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {detailUserStats.complaints}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Agenda</p>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {detailUserStats.events}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Catatan Iuran</p>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {detailUserStats.dues}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    NIK Karyawan
                  </label>
                  <input
                    type="text"
                    required
                    value={editNik}
                    onChange={(e) => setEditNik(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Username Login (Wajib)
                  </label>
                  <input
                    type="text"
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="username.anggota (min. 3 karakter)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Departemen
                  </label>
                  <select
                    value={editDeptId}
                    onChange={(e) => setEditDeptId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {departmentsList.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Jabatan / Posisi
                  </label>
                  <input
                    type="text"
                    value={editPos}
                    onChange={(e) => setEditPos(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Shift Kerja</label>
                  <select
                    value={editShift}
                    onChange={(e) => setEditShift(e.target.value as PublicUser['shift'])}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {SHIFT_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    No. Telepon / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Peran Hak Akses (RBAC)
                  </label>
                  <select
                    value={editRole}
                    disabled={currentUser.role !== 'admin' || detailUser.id === currentUser.id}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="anggota">Anggota</option>
                    <option value="pengurus">Pengurus</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Status Akun
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as PublicUser['status'])}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="pending">Pending</option>
                    <option value="nonaktif" disabled={detailUser.id === currentUser.id}>
                      Nonaktif
                    </option>
                  </select>
                </div>
              </div>

              {currentUser.role === 'admin' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <KeyRound className="h-3.5 w-3.5 text-blue-900" />
                    Reset Kata Sandi Baru (Opsional)
                  </label>
                  <input
                    type="password"
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
                    placeholder="Kosongkan jika tidak ingin mengubah kata sandi (min. 8 karakter)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <UserCog className="h-3.5 w-3.5 text-blue-900" />
                  Kewenangan Hak Akses ({ROLE_DETAILS[editRole].label})
                </p>
                <ul className="space-y-1 text-xs text-slate-600">
                  {ROLE_DETAILS[editRole].permissions.map((perm) => (
                    <li key={perm} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{perm}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="mb-2 text-xs font-bold text-slate-800">Riwayat Login Terbaru Akun Ini</p>
                {detailUserLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada riwayat aktivitas login.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detailUserLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                      >
                        <span className="font-mono text-slate-700">{log.timestamp}</span>
                        <span className="text-slate-600">
                          {log.event} · {log.ipAddress}
                        </span>
                        <span
                          className={`font-semibold ${
                            log.status === 'Berhasil' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <div>
                  {currentUser.role === 'admin' && detailUser.id !== currentUser.id && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDeleteTargetUser(detailUser)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus Akun Permanen
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDetailUser(null)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                  >
                    {busy ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Akun */}
      {deleteTargetUser && (
        <div
          onClick={() => !busy && setDeleteTargetUser(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-user-modal-title"
            className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
                  Konfirmasi Penghapusan Akun
                </p>
                <h3 id="delete-user-modal-title" className="mt-1 text-base font-bold text-slate-900">
                  Hapus Akun {deleteTargetUser.name}?
                </h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteTargetUser(null)}
                aria-label="Tutup konfirmasi hapus akun"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
              <p>
                <span className="text-slate-500">No. KTA / NIK:</span>{' '}
                <strong className="font-mono text-slate-900">
                  {deleteTargetUser.memberId} / {deleteTargetUser.nik}
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Email:</span>{' '}
                <strong className="text-slate-900">{deleteTargetUser.email}</strong>
              </p>
              <p>
                <span className="text-slate-500">Peran Akses:</span>{' '}
                <strong className="text-slate-900">
                  {ROLE_DETAILS[deleteTargetUser.role].label}
                </strong>
              </p>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              Akun yang dihapus tidak dapat dipulihkan lagi, sesi login aktif pengguna tersebut akan
              langsung dihentikan, dan data keanggotaannya akan dikeluarkan dari daftar pengguna SPM.
            </p>
            {officersList.some((o) => o.userId === deleteTargetUser.id) && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                Anggota ini juga tercatat dalam Struktur Pengurus Organisasi dan data jabatannya akan ikut dihapus secara otomatis.
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteTargetUser(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteUser}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {busy ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Hapus Massal Anggota */}
      {bulkDeleteConfirmOpen && (
        <div
          onClick={() => !busy && setBulkDeleteConfirmOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-delete-users-modal-title"
            className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
                  Konfirmasi Penghapusan Massal
                </p>
                <h3
                  id="bulk-delete-users-modal-title"
                  className="mt-1 text-base font-bold text-slate-900"
                >
                  Hapus {selectedUserIds.length} Anggota Terpilih?
                </h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setBulkDeleteConfirmOpen(false)}
                aria-label="Tutup konfirmasi hapus massal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              Sebanyak <strong>{selectedUserIds.length}</strong> anggota yang dipilih akan dihapus
              secara permanen dari sistem (akun Anda sendiri tetap dilindungi jika ikut tercentang).
              Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setBulkDeleteConfirmOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmBulkDeleteUsers}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {busy ? 'Menghapus...' : 'Ya, Hapus Terpilih'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
