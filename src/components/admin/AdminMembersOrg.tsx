import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Eye,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
  X,
} from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { LoginLog, PublicUser, UserRole } from '../../types/spm';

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
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktif' | 'pending' | 'nonaktif'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [joinDateFrom, setJoinDateFrom] = useState('');
  const [joinDateTo, setJoinDateTo] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkDepartmentId, setBulkDepartmentId] = useState(
    departmentsList.find((d) => d.active)?.id || departmentsList[0]?.id || ''
  );
  const [showRbacMatrix, setShowRbacMatrix] = useState(false);

  // Add Member / User state
  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uNik, setUNik] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uDept, setUDept] = useState(
    departmentsList.find((d) => d.active)?.id || departmentsList[0]?.id || 'dept-3'
  );
  const [uPos, setUPos] = useState('');
  const [uShift, setUShift] = useState<PublicUser['shift']>('Shift 1 (Pagi)');
  const [uPhone, setUPhone] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<UserRole>('anggota');
  const [uStatus, setUStatus] = useState<PublicUser['status']>('aktif');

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

  // Add Officer state
  const [oName, setOName] = useState('');
  const [oPos, setOPos] = useState('Kepala Bidang');
  const [oDiv, setODiv] = useState('');
  const [oEmail, setOEmail] = useState('');
  const [oResp, setOResp] = useState('');

  const [busy, setBusy] = useState(false);
  const [updatingStatusUserId, setUpdatingStatusUserId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setNoticeMsg('');
    setSelectedUserIds([]);
    setRoleFilter('all');
    setDetailUser(null);
    setDeleteTargetUser(null);
    setBulkDeleteConfirmOpen(false);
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

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleMemberUsers.filter((u) => {
      const matchDept = deptFilter === 'all' || u.departmentId === deptFilter;
      const matchStatus = statusFilter === 'all' || u.status === statusFilter;
      const matchRole = mode !== 'pengguna' || roleFilter === 'all' || u.role === roleFilter;
      if (!matchDept || !matchStatus || !matchRole) return false;

      const normalizedJoinDate = (u.joinDate || '').slice(0, 10);
      if (joinDateFrom && (!normalizedJoinDate || normalizedJoinDate < joinDateFrom)) {
        return false;
      }
      if (joinDateTo && (!normalizedJoinDate || normalizedJoinDate > joinDateTo)) {
        return false;
      }

      if (!q) return true;
      const deptName = departmentMap.get(u.departmentId)?.name?.toLowerCase() || '';
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.nik || '').toLowerCase().includes(q) ||
        (u.memberId || '').toLowerCase().includes(q) ||
        (u.positionTitle || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        deptName.includes(q) ||
        normalizedJoinDate.includes(q)
      );
    });
  }, [
    visibleMemberUsers,
    departmentMap,
    deptFilter,
    joinDateFrom,
    joinDateTo,
    mode,
    roleFilter,
    search,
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
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminCreateUser({
        name: uName,
        nik: uNik,
        email: uEmail,
        departmentId: uDept,
        positionTitle: uPos || 'Karyawan',
        shift: uShift,
        phone: uPhone || '-',
        password: uPassword.trim() || undefined,
        role: currentUser.role === 'admin' ? uRole : 'anggota',
        status: uStatus,
      });
      setUName('');
      setUNik('');
      setUEmail('');
      setUPos('');
      setUPhone('');
      setUPassword('');
      setURole('anggota');
      setUStatus('aktif');
      setShowAddUser(false);
      setNoticeMsg('Akun anggota baru berhasil ditambahkan dan tercatat di sistem.');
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
    if (editNewPassword.trim() && editNewPassword.trim().length < 6) {
      setErrorMsg('Kata sandi baru minimal harus 6 karakter.');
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

  const handleCreateOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminCreateOfficer({
        name: oName,
        position: oPos,
        division: oDiv,
        email: oEmail,
        responsibilities: oResp,
        period: data.settings?.activePeriod || '2026-2029',
      });
      setOName('');
      setODiv('');
      setOEmail('');
      setOResp('');
      setNoticeMsg('Data pengurus baru berhasil disimpan.');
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
      setNoticeMsg('Data pengurus berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data pengurus.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'pengurus') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Pengurus Organisasi</h1>
          <p className="text-sm text-slate-500">
            Kelola susunan pengurus aktif dan riwayat kepengurusan SPM Farmasi.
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

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleCreateOfficer}
            className="lg:col-span-4 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start"
          >
            <h2 className="text-base font-bold text-slate-900">Tambah Jabatan Pengurus</h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap</label>
              <input
                type="text"
                required
                value={oName}
                onChange={(e) => setOName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Jabatan</label>
              <select
                value={oPos}
                onChange={(e) => setOPos(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Ketua">Ketua</option>
                <option value="Wakil Ketua">Wakil Ketua</option>
                <option value="Sekretaris">Sekretaris</option>
                <option value="Wakil Sekretaris">Wakil Sekretaris</option>
                <option value="Bendahara">Bendahara</option>
                <option value="Wakil Bendahara">Wakil Bendahara</option>
                <option value="Kepala Bidang">Kepala Bidang</option>
                <option value="Anggota Pengurus">Anggota Pengurus</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Bidang / Divisi (Opsional)
              </label>
              <input
                type="text"
                value={oDiv}
                onChange={(e) => setODiv(e.target.value)}
                placeholder="Contoh: Bidang Advokasi & Hukum"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email Pengurus</label>
              <input
                type="email"
                value={oEmail}
                onChange={(e) => setOEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Deskripsi Tanggung Jawab
              </label>
              <textarea
                rows={3}
                value={oResp}
                onChange={(e) => setOResp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950"
            >
              Simpan Pengurus
            </button>
          </form>

          <div className="lg:col-span-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Nama Pengurus</th>
                  <th className="px-4 py-3">Jabatan</th>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {officersList.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                      Belum ada data pengurus yang terdaftar.
                    </td>
                  </tr>
                ) : (
                  officersList.map((off) => (
                    <tr key={off.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{off.name}</p>
                        <p className="text-xs text-slate-500">{off.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-blue-900">{off.position}</p>
                        {off.division && <p className="text-slate-500">{off.division}</p>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{off.period}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteOfficer(off.id)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ANGGOTA & PENGGUNA (RBAC)
  const hasActiveFilter =
    search.trim() !== '' ||
    deptFilter !== 'all' ||
    statusFilter !== 'all' ||
    (mode === 'pengguna' && roleFilter !== 'all') ||
    joinDateFrom !== '' ||
    joinDateTo !== '';

  const resetFilters = () => {
    setSearch('');
    setDeptFilter('all');
    setStatusFilter('all');
    setRoleFilter('all');
    setJoinDateFrom('');
    setJoinDateTo('');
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
              ? 'Verifikasi pendaftar baru, aktifkan/nonaktifkan keanggotaan, dan kelola sebaran departemen.'
              : 'Seluruh anggota yang terdaftar di SPM otomatis tercatat di sini. Kelola detail akun, peran RBAC, reset kata sandi, dan hapus akun.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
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
          className="space-y-4 rounded-xl border border-blue-200 bg-white p-6"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {mode === 'pengguna' ? 'Tambah Akun Pengguna Baru' : 'Tambah Anggota Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddUser(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <input
              type="text"
              required
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              placeholder="Nama Lengkap *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={uNik}
              onChange={(e) => setUNik(e.target.value)}
              placeholder="NIK Karyawan *"
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
            <input
              type="email"
              required
              value={uEmail}
              onChange={(e) => setUEmail(e.target.value)}
              placeholder="Email *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={uDept}
              onChange={(e) => setUDept(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {departmentsList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={uPos}
              onChange={(e) => setUPos(e.target.value)}
              placeholder="Jabatan / Unit Kerja"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {mode === 'pengguna' ? (
              <select
                value={uShift}
                onChange={(e) => setUShift(e.target.value as PublicUser['shift'])}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {SHIFT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            ) : null}
            {mode === 'pengguna' && (
              <>
                <input
                  type="text"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  placeholder="No. Telepon / WhatsApp"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  placeholder="Kata Sandi Awal (min 6 karakter, opsional)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </>
            )}
            <div className="flex gap-2">
              {currentUser.role === 'admin' && (
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="anggota">Anggota</option>
                  <option value="pengurus">Pengurus</option>
                  <option value="admin">Admin</option>
                </select>
              )}
              {mode === 'pengguna' && (
                <select
                  value={uStatus}
                  onChange={(e) => setUStatus(e.target.value as PublicUser['status'])}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="aktif">Aktif</option>
                  <option value="pending">Pending</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              )}
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                Simpan
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-2.5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'pengguna'
                  ? 'Cari nama, email, username, NIK, No. KTA, atau jabatan...'
                  : 'Cari nama, email, NIK, atau nomor KTA...'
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
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter berdasarkan departemen"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
          >
            <option value="all">Semua Departemen</option>
            {departmentsList.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'aktif' | 'pending' | 'nonaktif')
            }
            aria-label="Filter berdasarkan status keanggotaan"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
          >
            <option value="all">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="pending">Pending</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span>Rentang Tgl Bergabung:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Dari</span>
              <input
                type="date"
                value={joinDateFrom}
                max={joinDateTo || undefined}
                onChange={(e) => setJoinDateFrom(e.target.value)}
                aria-label="Tanggal bergabung mulai dari"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Sampai</span>
              <input
                type="date"
                value={joinDateTo}
                min={joinDateFrom || undefined}
                onChange={(e) => setJoinDateTo(e.target.value)}
                aria-label="Tanggal bergabung sampai dengan"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
              />
            </label>
            {(joinDateFrom || joinDateTo) && (
              <button
                type="button"
                onClick={() => {
                  setJoinDateFrom('');
                  setJoinDateTo('');
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <X className="h-3 w-3" />
                Hapus Tanggal
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Menampilkan <strong className="font-semibold text-slate-800">{filteredUsers.length}</strong>{' '}
            dari <strong className="font-semibold text-slate-800">{visibleMemberUsers.length}</strong>{' '}
            {mode === 'pengguna' ? 'pengguna / anggota terdaftar' : 'anggota'}
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-blue-900 hover:underline"
            >
              Reset filter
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
                <th className="px-4 py-3">
                  {mode === 'pengguna' ? 'Nama, Email & Kontak' : 'Nama & Email'}
                </th>
                <th className="px-4 py-3">
                  {mode === 'pengguna' ? 'Departemen & Jabatan' : 'Departemen'}
                </th>
                <th className="px-4 py-3">
                  {mode === 'pengguna' ? 'Bergabung & Login Terakhir' : 'Tgl Bergabung'}
                </th>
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
                        {mode === 'pengguna' && u.username && (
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
                        {mode === 'pengguna' && u.phone && u.phone !== '-' && (
                          <p className="font-mono text-[11px] text-slate-400">{u.phone}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-800">{dept?.name || '-'}</p>
                        {mode === 'pengguna' && (
                          <p className="text-slate-600">{u.positionTitle || '-'}</p>
                        )}
                        <p className="text-slate-500">{u.shift}</p>
                        {mode === 'pengguna' && stats && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {stats.polls} voting · {stats.aspirations} aspirasi · {stats.events} agenda
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="whitespace-nowrap font-mono text-slate-700">
                          {u.joinDate || '-'}
                        </p>
                        {mode === 'pengguna' && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {lastLogin ? (
                              <>
                                Login:{' '}
                                <span className="font-mono">{lastLogin.timestamp}</span>{' '}
                                <span
                                  className={
                                    lastLogin.status === 'Berhasil'
                                      ? 'font-semibold text-emerald-700'
                                      : 'font-semibold text-red-700'
                                  }
                                >
                                  ({lastLogin.status})
                                </span>
                              </>
                            ) : (
                              'Belum pernah login'
                            )}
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
                    Username Login (Opsional)
                  </label>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="Kosongkan jika login pakai email/KTA"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                    placeholder="Kosongkan jika tidak ingin mengubah kata sandi (min. 6 karakter)"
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
