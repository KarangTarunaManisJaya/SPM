import React, { useState } from 'react';
import { Plus, Edit3, Power } from 'lucide-react';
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
  const [baseMemberCount, setBaseMemberCount] = useState(15);
  const [description, setDescription] = useState('');
  const [laborIssuesSummary, setLaborIssuesSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const openCreate = () => {
    setErrorMsg('');
    setNoticeMsg('');
    setEditing(null);
    setCreating(true);
    setCode('');
    setName('');
    setCategory('Operasional & Produksi');
    setCoordinatorName('');
    setCoordinatorPhone('');
    setRepresentativeName('');
    setBaseMemberCount(15);
    setDescription('');
    setLaborIssuesSummary('');
  };

  const openEdit = (dept: Department) => {
    setErrorMsg('');
    setNoticeMsg('');
    setCreating(false);
    setEditing(dept);
    setCode(dept.code);
    setName(dept.name);
    setCategory(dept.category);
    setCoordinatorName(dept.coordinatorName);
    setCoordinatorPhone(dept.coordinatorPhone);
    setRepresentativeName(dept.representativeName);
    setBaseMemberCount(dept.baseMemberCount);
    setDescription(dept.description);
    setLaborIssuesSummary(dept.laborIssuesSummary);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      if (creating) {
        await api.adminCreateDepartment({
          code,
          name,
          category,
          coordinatorName,
          coordinatorPhone,
          representativeName,
          baseMemberCount,
          description,
          laborIssuesSummary,
        });
        setNoticeMsg('Departemen baru berhasil ditambahkan.');
      } else if (editing) {
        await api.adminUpdateDepartment(editing.id, {
          code,
          name,
          category,
          coordinatorName,
          coordinatorPhone,
          representativeName,
          baseMemberCount,
          description,
          laborIssuesSummary,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Departemen Perusahaan Farmasi</h1>
          <p className="text-sm text-slate-500">
            Kelola 24 departemen awal maupun tambah, ubah, perbarui koordinator, atau nonaktifkan departemen.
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Jumlah Anggota</label>
              <input
                type="number"
                min={0}
                value={baseMemberCount}
                onChange={(e) => setBaseMemberCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
              />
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

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Departemen</th>
                <th className="px-4 py-3">Koordinator & Perwakilan</th>
                <th className="px-4 py-3 text-right">Anggota</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.departments.map((dept) => (
                <tr key={dept.id} className={!dept.active ? 'bg-slate-50/70 opacity-70' : ''}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-900">{dept.code}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{dept.name}</p>
                    <p className="text-xs text-slate-500">{dept.category}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-slate-800">{dept.coordinatorName}</p>
                    <p className="text-slate-500">Wakil: {dept.representativeName}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {dept.baseMemberCount}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    <span className={dept.active ? 'text-emerald-700' : 'text-slate-500'}>
                      {dept.active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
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
                        onClick={() => handleToggleActive(dept)}
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                          dept.active
                            ? 'border-red-200 text-red-700 hover:bg-red-50'
                            : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        {dept.active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
