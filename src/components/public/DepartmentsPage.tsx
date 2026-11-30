import React, { useEffect, useState } from 'react';
import { Search, Users, UserCheck, AlertCircle, Briefcase } from 'lucide-react';
import { Department } from '../../types/spm';

interface DepartmentsPageProps {
  departments: Department[];
  publicAspirations: {
    id: string;
    departmentId: string;
    departmentName: string;
    title: string;
    content: string;
    createdAt: string;
    status: string;
    officialResponse?: string;
    authorName: string;
  }[];
  onOpenAuth: () => void;
}

export const DepartmentsPage: React.FC<DepartmentsPageProps> = ({
  departments,
  publicAspirations,
  onOpenAuth,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    departments.find((d) => d.active && d.id === 'dept-3')?.id ||
      departments.find((d) => d.active)?.id ||
      departments[0]?.id ||
      ''
  );

  const categories = ['Semua', 'Operasional & Produksi', 'Kualitas & Riset', 'Teknik & Logistik', 'Korporat & Pendukung'];

  const activeDepartments = departments.filter((d) => d.active);

  useEffect(() => {
    if (
      activeDepartments.length > 0 &&
      !activeDepartments.some((d) => d.id === selectedDeptId)
    ) {
      setSelectedDeptId(
        activeDepartments.find((d) => d.id === 'dept-3')?.id || activeDepartments[0].id
      );
    }
  }, [activeDepartments, selectedDeptId]);
  const filtered = activeDepartments.filter((d) => {
    const matchCat = categoryFilter === 'Semua' || d.category === categoryFilter;
    const matchQuery =
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.code.toLowerCase().includes(search.toLowerCase()) ||
      d.coordinatorName.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchQuery;
  });

  const selectedDept: Department | null =
    filtered.find((d) => d.id === selectedDeptId) ||
    filtered[0] ||
    activeDepartments.find((d) => d.id === selectedDeptId) ||
    activeDepartments[0] ||
    null;

  const deptAspirations = selectedDept
    ? publicAspirations.filter((a) => a.departmentId === selectedDept.id)
    : [];

  const totalMembers = activeDepartments.reduce((sum, d) => sum + d.baseMemberCount, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-6 py-12">
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-semibold text-blue-900">Struktur Unit Kerja Perusahaan Farmasi</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Daftar {activeDepartments.length} Departemen & Keterwakilan SPM
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Pantau jumlah anggota SPM, koordinator departemen, perwakilan, aspirasi unit kerja, serta isu ketenagakerjaan spesifik di masing-masing departemen.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-3 text-right">
          <p className="text-xs text-slate-500">Total Anggota Lintas Departemen</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totalMembers.toLocaleString('id-ID')} Pekerja
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari departemen atau koordinator..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-900 focus:outline-hidden"
          />
        </div>
      </div>

      {/* Master-Detail View */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Department Table/List */}
        <div className="lg:col-span-7 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Departemen</th>
                  <th className="px-4 py-3">Koordinator</th>
                  <th className="px-4 py-3 text-right">Anggota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((dept) => {
                  const isSelected = selectedDept?.id === dept.id;
                  return (
                    <tr
                      key={dept.id}
                      onClick={() => setSelectedDeptId(dept.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-900">
                        {dept.code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{dept.name}</p>
                        <p className="text-xs text-slate-500">{dept.category}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {dept.coordinatorName}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {dept.baseMemberCount}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                      Tidak ada departemen yang cocok dengan pencarian Anda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Department Detail Inspector */}
        <div className="lg:col-span-5">
          {selectedDept ? (
            <div className="sticky top-24 space-y-6 rounded-xl border border-slate-200 bg-white p-6">
              <div className="border-b border-slate-100 pb-4">
                <p className="font-mono text-xs font-semibold text-blue-900">
                  {selectedDept.code} · {selectedDept.category}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">{selectedDept.name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{selectedDept.description}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Users className="h-3.5 w-3.5" />
                    <span>Jumlah Anggota</span>
                  </div>
                  <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {selectedDept.baseMemberCount}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Koordinator Unit</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                    {selectedDept.coordinatorName}
                  </p>
                  <p className="text-xs text-slate-500">Wakil: {selectedDept.representativeName}</p>
                </div>
              </div>

              <div>
                <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Briefcase className="h-3.5 w-3.5 text-blue-900" />
                  Program Kerja Departemen
                </h3>
                <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                  {selectedDept.workPrograms.map((prog, idx) => (
                    <li key={idx}>· {prog}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                  Catatan Permasalahan Ketenagakerjaan
                </h3>
                <p className="mt-1.5 rounded-lg bg-amber-50/60 p-3 text-sm text-slate-700">
                  {selectedDept.laborIssuesSummary}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Aspirasi Departemen ({deptAspirations.length})
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-xs font-semibold text-blue-900 hover:underline"
                  >
                    Kirim Aspirasi
                  </button>
                </div>
                {deptAspirations.length > 0 ? (
                  <div className="mt-2 space-y-2.5">
                    {deptAspirations.map((asp) => (
                      <div key={asp.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                        <div className="flex items-center justify-between text-slate-500">
                          <span>{asp.authorName} · {asp.createdAt}</span>
                          <span className="font-semibold text-blue-900">{asp.status}</span>
                        </div>
                        <p className="mt-1 font-semibold text-slate-900">{asp.title}</p>
                        <p className="mt-1 text-slate-600">{asp.content}</p>
                        {asp.officialResponse && (
                          <p className="mt-2 border-t border-slate-100 pt-2 text-slate-700">
                            <span className="font-semibold">Tanggapan Pengurus:</span> {asp.officialResponse}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    Belum ada aspirasi tercatat untuk departemen ini. Anggota dapat menyampaikan usulan melalui Portal Anggota.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
