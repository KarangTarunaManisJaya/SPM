import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Calendar, CheckSquare, Plus, Search, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { PublicUser, UserRole } from '../../types/spm';

interface AdminMembersOrgProps {
  mode: 'anggota' | 'pengurus' | 'pengguna';
  currentUser: PublicUser;
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

export const AdminMembersOrg: React.FC<AdminMembersOrgProps> = ({
  mode,
  currentUser,
  data,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktif' | 'pending' | 'nonaktif'>('all');
  const [joinDateFrom, setJoinDateFrom] = useState('');
  const [joinDateTo, setJoinDateTo] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkDepartmentId, setBulkDepartmentId] = useState(
    data.departments.find((d) => d.active)?.id || data.departments[0]?.id || ''
  );

  // Add Member state
  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uNik, setUNik] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uDept, setUDept] = useState(
    data.departments.find((d) => d.active)?.id || data.departments[0]?.id || 'dept-3'
  );
  const [uPos, setUPos] = useState('');
  const [uRole, setURole] = useState<UserRole>('anggota');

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
  }, [mode]);

  const visibleMemberUsers = useMemo(
    () =>
      data.users.filter(
        (u) =>
          u.id !== 'usr-superadmin' &&
          u.username?.toLowerCase() !== 'administrator' &&
          u.memberId?.toUpperCase() !== 'SPM-ADM-0000' &&
          u.email?.toLowerCase() !== 'administrator@spmfarmasi.or.id'
      ),
    [data.users]
  );

  useEffect(() => {
    const validIds = new Set(visibleMemberUsers.map((u) => u.id));
    setSelectedUserIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [visibleMemberUsers]);

  useEffect(() => {
    if (
      (!bulkDepartmentId || !data.departments.some((d) => d.id === bulkDepartmentId)) &&
      data.departments.length > 0
    ) {
      setBulkDepartmentId(data.departments.find((d) => d.active)?.id || data.departments[0].id);
    }
  }, [bulkDepartmentId, data.departments]);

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
        role: uRole,
      });
      setUName('');
      setUNik('');
      setUEmail('');
      setUPos('');
      setURole('anggota');
      setShowAddUser(false);
      setNoticeMsg('Anggota baru berhasil ditambahkan ke sistem.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan anggota baru.');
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
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateUser(user.id, { role });
      setNoticeMsg(`Peran akses ${user.name} diubah menjadi "${role}".`);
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
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status anggota secara massal.');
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
      const deptName = data.departments.find((d) => d.id === bulkDepartmentId)?.name || 'departemen terpilih';
      setNoticeMsg(`${res.updatedCount} anggota berhasil ditetapkan ke departemen ${deptName}.`);
      setSelectedUserIds([]);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menetapkan departemen anggota secara massal.');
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
        period: data.settings.activePeriod,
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
          <form onSubmit={handleCreateOfficer} className="lg:col-span-4 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start">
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Bidang / Divisi (Opsional)</label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Deskripsi Tanggung Jawab</label>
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
                {data.officers.map((off) => (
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
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ANGGOTA & PENGGUNA (RBAC)
  const departmentMap = useMemo(
    () => new Map(data.departments.map((d) => [d.id, d])),
    [data.departments]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleMemberUsers.filter((u) => {
      const matchDept = deptFilter === 'all' || u.departmentId === deptFilter;
      const matchStatus = statusFilter === 'all' || u.status === statusFilter;
      if (!matchDept || !matchStatus) return false;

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
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.nik.toLowerCase().includes(q) ||
        u.memberId.toLowerCase().includes(q) ||
        u.positionTitle.toLowerCase().includes(q) ||
        deptName.includes(q) ||
        normalizedJoinDate.includes(q)
      );
    });
  }, [visibleMemberUsers, departmentMap, deptFilter, joinDateFrom, joinDateTo, search, statusFilter]);

  const hasActiveFilter =
    search.trim() !== '' ||
    deptFilter !== 'all' ||
    statusFilter !== 'all' ||
    joinDateFrom !== '' ||
    joinDateTo !== '';

  const resetFilters = () => {
    setSearch('');
    setDeptFilter('all');
    setStatusFilter('all');
    setJoinDateFrom('');
    setJoinDateTo('');
  };

  const selectedIdSet = useMemo(() => new Set(selectedUserIds), [selectedUserIds]);
  const visibleSelectedCount = useMemo(
    () => filteredUsers.filter((u) => selectedIdSet.has(u.id)).length,
    [filteredUsers, selectedIdSet]
  );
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

  const statusSummary = useMemo(() => {
    let aktif = 0;
    let pending = 0;
    let nonaktif = 0;
    for (const u of visibleMemberUsers) {
      if (u.status === 'aktif') aktif += 1;
      else if (u.status === 'pending') pending += 1;
      else nonaktif += 1;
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
      aktifPct: toPct(aktif),
      pendingPct: toPct(pending),
      nonaktifPct: toPct(nonaktif),
      aktifWidth,
      pendingWidth,
      nonaktifWidth,
    };
  }, [visibleMemberUsers]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === 'anggota' ? 'Manajemen Anggota Serikat Pekerja' : 'Manajemen Pengguna dan Hak Akses (RBAC)'}
          </h1>
          <p className="text-sm text-slate-500">
            {mode === 'anggota'
              ? 'Verifikasi pendaftar baru, aktifkan/nonaktifkan keanggotaan, dan kelola sebaran departemen.'
              : 'Atur peran akses pengguna sistem antara Anggota, Pengurus, dan Administrator.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddUser(!showAddUser)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 self-start"
        >
          <Plus className="h-4 w-4" />
          Tambah Anggota
        </button>
      </div>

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
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-4 rounded-xl border border-blue-200 bg-white p-6 sm:grid-cols-3">
          <input
            type="text"
            required
            value={uName}
            onChange={(e) => setUName(e.target.value)}
            placeholder="Nama Lengkap"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={uNik}
            onChange={(e) => setUNik(e.target.value)}
            placeholder="NIK Karyawan"
            className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
          />
          <input
            type="email"
            required
            value={uEmail}
            onChange={(e) => setUEmail(e.target.value)}
            placeholder="Email"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={uDept}
            onChange={(e) => setUDept(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {data.departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <input
            type="text"
            value={uPos}
            onChange={(e) => setUPos(e.target.value)}
            placeholder="Jabatan / Unit Kerja"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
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
            <button
              type="submit"
              disabled={busy}
              className="flex-1 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
            >
              Simpan
            </button>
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
              placeholder="Cari nama, email, NIK, atau nomor KTA..."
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
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter berdasarkan departemen"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
          >
            <option value="all">Semua Departemen</option>
            {data.departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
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
            Menampilkan <strong className="font-semibold text-slate-800">{filteredUsers.length}</strong> dari{' '}
            <strong className="font-semibold text-slate-800">{visibleMemberUsers.length}</strong> anggota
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
                {data.departments.map((d) => (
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
                <th className="px-4 py-3">Nama & Email</th>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Tgl Bergabung</th>
                <th className="px-4 py-3">Peran</th>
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
                        <p className="text-slate-500">{u.nik}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-800">{dept?.name || '-'}</p>
                        <p className="text-slate-500">{u.shift}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                        {u.joinDate || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {mode === 'pengguna' && currentUser.role === 'admin' ? (
                          <select
                            value={u.role}
                            onChange={(e) => handleChangeRole(u, e.target.value as UserRole)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                          >
                            <option value="anggota">Anggota</option>
                            <option value="pengurus">Pengurus</option>
                            <option value="admin">Admin</option>
                          </select>
                        ) : (
                          <span className="font-semibold capitalize text-slate-700">{u.role}</span>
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
                          <option value="nonaktif" disabled={u.id === currentUser.id}>
                            Nonaktif
                          </option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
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
  );
};
