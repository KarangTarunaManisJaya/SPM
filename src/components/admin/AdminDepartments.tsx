import React, { useMemo, useState } from 'react';
import { Plus, Edit3, Power, Search, Trash2 } from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { Department } from '../../types/spm';

interface AdminDepartmentsProps {
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

export const AdminDepartments: React.FC<AdminDepartmentsProps> = ({ data, onRefresh }) => {
  const [editing, setEditing] = useState<Department | null>(null);
  const [creating, setCreating] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Department['category']>('Operasional & Produksi');
  const [coordinatorName, setCoordinatorName] = useState('');
  const [coordinatorPhone, setCoordinatorPhone] = useState('');
  const [representativeName, setRepresentativeName] = useState('');
  const [description, setDescription] = useState('');
  const [laborIssuesSummary, setLaborIssuesSummary] = useState('');
  const [workProgramsText, setWorkProgramsText] = useState('');

  const [deptSearch, setDeptSearch] = useState('');
  const [deptCatFilter, setDeptCatFilter] = useState<'Semua' | Department['category']>('Semua');
  const [deptStatusFilter, setDeptStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [confirmDeleteDeptId, setConfirmDeleteDeptId] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // Hitung jumlah anggota secara real-time dari data Manajemen Anggota (data.users)
  const memberStatsByDeptId = useMemo(() => {
    const map = new Map<string, { total: number; active: number }>();
    for (const u of data.users || []) {
      const isHiddenSuperAdmin =
        u.id === 'usr-superadmin' ||
        u.username?.toLowerCase() === 'administrator' ||
        u.memberId?.toUpperCase() === 'SPM-ADM-0000' ||
        u.email?.toLowerCase() === 'administrator@spmfarmasi.or.id';
      if (isHiddenSuperAdmin || !u.departmentId) continue;
      const current = map.get(u.departmentId) || { total: 0, active: 0 };
      current.total += 1;
      if (u.status === 'aktif') {
        current.active += 1;
      }
      map.set(u.departmentId, current);
    }
    return map;
  }, [data.users]);

  const getDeptMemberStats = (deptId: string) =>
    memberStatsByDeptId.get(deptId) || { total: 0, active: 0 };

  const openCreate = () => {
    setErrorMsg('');
    setNoticeMsg('');
    setConfirmDeleteDeptId(null);
    setEditing(null);
    setCreating(true);
    setCode('');
    setName('');
    setCategory('Operasional & Produksi');
    setCoordinatorName('');
    setCoordinatorPhone('');
    setRepresentativeName('');
    setDescription('');
    setLaborIssuesSummary('');
    setWorkProgramsText('');
  };

  const openEdit = (dept: Department) => {
    setErrorMsg('');
    setNoticeMsg('');
    setConfirmDeleteDeptId(null);
    setCreating(false);
    setEditing(dept);
    setCode(dept.code);
    setName(dept.name);
    setCategory(dept.category);
    setCoordinatorName(dept.coordinatorName);
    setCoordinatorPhone(dept.coordinatorPhone);
    setRepresentativeName(dept.representativeName);
    setDescription(dept.description);
    setLaborIssuesSummary(dept.laborIssuesSummary);
    setWorkProgramsText((dept.workPrograms || []).join('\n'));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    const workPrograms = workProgramsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    try {
      if (creating) {
        await api.adminCreateDepartment({
          code,
          name,
          category,
          coordinatorName,
          coordinatorPhone,
          representativeName,
          baseMemberCount: 0,
          description,
          laborIssuesSummary,
          workPrograms,
        });
        setNoticeMsg('Departemen baru berhasil ditambahkan.');
      } else if (editing) {
        const liveCount = getDeptMemberStats(editing.id).total;
        await api.adminUpdateDepartment(editing.id, {
          code,
          name,
          category,
          coordinatorName,
          coordinatorPhone,
          representativeName,
          baseMemberCount: liveCount,
          description,
          laborIssuesSummary,
          workPrograms,
        });
        setNoticeMsg(`Data departemen "${name}" berhasil diperbarui.`);
      }
      setCreating(false);
      setEditing(null);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data departemen.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (dept: Department) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateDepartment(dept.id, { active: !dept.active });
      setNoticeMsg(`Departemen "${dept.name}" berhasil ${dept.active ? 'dinonaktifkan' : 'diaktifkan'}.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status departemen.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDept = async (dept: Department) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminDeleteDepartment(dept.id);
      setConfirmDeleteDeptId(null);
      setNoticeMsg(`Departemen "${dept.name}" berhasil dihapus.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus departemen.');
    } finally {
      setBusy(false);
    }
  };

  const filteredDepartments = data.departments.filter((dept) => {
    if (deptCatFilter !== 'Semua' && dept.category !== deptCatFilter) return false;
    if (deptStatusFilter === 'active' && !dept.active) return false;
    if (deptStatusFilter === 'inactive' && dept.active) return false;
    if (deptSearch.trim()) {
      const q = deptSearch.trim().toLowerCase();
      const hit =
        dept.code.toLowerCase().includes(q) ||
        dept.name.toLowerCase().includes(q) ||
        dept.coordinatorName.toLowerCase().includes(q) ||
        dept.representativeName.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const filteredTotalMembers = filteredDepartments.reduce(
    (sum, dept) => sum + getDeptMemberStats(dept.id).total,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Departemen Perusahaan Farmasi</h1>
          <p className="text-sm text-slate-500">
            Kelola departemen unit kerja, koordinator, program kerja, status aktif, maupun tambah/hapus unit.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 self-start"
        >
          <Plus className="h-4 w-4" />
          Tambah Departemen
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

      {(creating || editing) && (
        <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-blue-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">
            {creating ? 'Tambah Departemen Baru' : `Ubah Departemen: ${editing?.name}`}
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Kode</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="MISAL: BIO"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nama Departemen</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Kategori Unit</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Department['category'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Operasional & Produksi">Operasional & Produksi</option>
                <option value="Kualitas & Riset">Kualitas & Riset</option>
                <option value="Teknik & Logistik">Teknik & Logistik</option>
                <option value="Korporat & Pendukung">Korporat & Pendukung</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Koordinator Departemen</label>
              <input
                type="text"
                required
                value={coordinatorName}
                onChange={(e) => setCoordinatorName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Telepon Koordinator</label>
              <input
                type="text"
                value={coordinatorPhone}
                onChange={(e) => setCoordinatorPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Perwakilan Anggota</label>
              <input
                type="text"
                value={representativeName}
                onChange={(e) => setRepresentativeName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Jumlah Anggota (Otomatis)</label>
              <div className="flex h-[38px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-600">
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {editing ? getDeptMemberStats(editing.id).total : 0}
                </span>
                <span className="text-[11px] text-slate-500">Sync Manajemen Anggota</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Deskripsi Departemen</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Ringkasan Isu Ketenagakerjaan</label>
              <textarea
                rows={2}
                value={laborIssuesSummary}
                onChange={(e) => setLaborIssuesSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Program Kerja Departemen <span className="font-normal text-slate-400">(Satu poin per baris)</span>
            </label>
            <textarea
              rows={3}
              value={workProgramsText}
              onChange={(e) => setWorkProgramsText(e.target.value)}
              placeholder={'Contoh:\nAudit K3 ruang produksi tiap kuartal\nPendampingan jadwal shift & lembur'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : 'Simpan Departemen'}
            </button>
            <button
              type="button"
              onClick={() => { setCreating(false); setEditing(null); }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-12 sm:items-center">
        <div className="relative sm:col-span-5">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={deptSearch}
            onChange={(e) => setDeptSearch(e.target.value)}
            placeholder="Cari kode, nama unit, atau koordinator..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
          />
        </div>
        <select
          value={deptCatFilter}
          onChange={(e) => setDeptCatFilter(e.target.value as 'Semua' | Department['category'])}
          className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
        >
          <option value="Semua">Semua Kategori Unit</option>
          <option value="Operasional & Produksi">Operasional & Produksi</option>
          <option value="Kualitas & Riset">Kualitas & Riset</option>
          <option value="Teknik & Logistik">Teknik & Logistik</option>
          <option value="Korporat & Pendukung">Korporat & Pendukung</option>
        </select>
        <div className="sm:col-span-3 flex items-center justify-between gap-2">
          <select
            value={deptStatusFilter}
            onChange={(e) => setDeptStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
          <span className="shrink-0 font-mono text-xs text-slate-500 tabular-nums">
            {filteredDepartments.length}/{data.departments.length}
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Koordinator & Perwakilan</th>
                <th
                  className="px-4 py-3 text-right whitespace-nowrap"
                  title="Dihitung otomatis secara real-time dari data Manajemen Anggota"
                >
                  <div>Anggota</div>
                  <div className="text-[10px] font-normal text-slate-400">Real-time · {filteredTotalMembers.toLocaleString('id-ID')}</div>
                </th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDepartments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    Tidak ada departemen yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredDepartments.map((dept) => {
                  const isConfirmingDelete = confirmDeleteDeptId === dept.id;
                  const memberStats = getDeptMemberStats(dept.id);
                  const nonActiveCount = memberStats.total - memberStats.active;
                  return (
                    <tr key={dept.id} className={!dept.active ? 'bg-slate-50/70 opacity-75' : ''}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-900">{dept.code}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{dept.name}</p>
                        <p className="text-xs text-slate-500">
                          {dept.category}
                          {dept.workPrograms?.length ? ` · ${dept.workPrograms.length} program kerja` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-800">{dept.coordinatorName}</p>
                        <p className="text-slate-500">Wakil: {dept.representativeName || '-'}</p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          {memberStats.total.toLocaleString('id-ID')}
                        </div>
                        {memberStats.total > 0 && nonActiveCount > 0 && (
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {memberStats.active} aktif
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span className={dept.active ? 'text-emerald-700' : 'text-slate-500'}>
                          {dept.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(dept)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3 w-3" />
                            Ubah
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleActive(dept)}
                            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                              dept.active
                                ? 'border-amber-200 text-amber-800 hover:bg-amber-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            {dept.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          {isConfirmingDelete ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteDept(dept)}
                                className="rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                Yakin Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDeptId(null)}
                                className="rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                Batal
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDeptId(dept.id)}
                              title="Hapus Departemen"
                              className="inline-flex items-center gap-1 rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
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
  );
};
