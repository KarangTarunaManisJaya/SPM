import React, { useEffect, useState } from 'react';
import { Plus, Trash2, UserCheck, UserX } from 'lucide-react';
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
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setNoticeMsg('');
  }, [mode]);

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
      setShowAddUser(false);
      setNoticeMsg('Anggota baru berhasil ditambahkan ke sistem.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan anggota baru.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserStatus = async (user: PublicUser) => {
    const nextStatus = user.status === 'aktif' ? 'nonaktif' : 'aktif';
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateUser(user.id, { status: nextStatus });
      setNoticeMsg(`Status keanggotaan ${user.name} diperbarui menjadi "${nextStatus}".`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status anggota.');
    } finally {
      setBusy(false);
    }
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
  const filteredUsers = data.users.filter((u) => {
    const matchDept = deptFilter === 'all' || u.departmentId === deptFilter;
    const matchSearch =
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.nik.includes(search) ||
      u.memberId.toLowerCase().includes(search.toLowerCase());
    return matchDept && matchSearch;
  });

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

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama, NIK, atau nomor KTA..."
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
        />
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
        >
          <option value="all">Semua Departemen</option>
          {data.departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">No. KTA / NIK</th>
                <th className="px-4 py-3">Nama & Email</th>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Peran</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const dept = data.departments.find((d) => d.id === u.departmentId);
                return (
                  <tr key={u.id}>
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
                    <td className="px-4 py-3 text-xs font-semibold capitalize">
                      <span
                        className={
                          u.status === 'aktif'
                            ? 'text-emerald-700'
                            : u.status === 'pending'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleUserStatus(u)}
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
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
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
