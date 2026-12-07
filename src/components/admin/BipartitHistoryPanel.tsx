import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  History,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  BipartitYearTimelineEntry,
  buildBipartitYearTimeline,
} from '../../lib/bipartitHistoryView';
import { Complaint, SystemSettings } from '../../types/spm';

interface BipartitHistoryPanelProps {
  settings: SystemSettings;
  complaints: Complaint[];
}

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\u0000-\u0020]+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const BipartitHistoryPanel: React.FC<BipartitHistoryPanelProps> = ({
  settings,
  complaints,
}) => {
  const timeline = useMemo(
    () => buildBipartitYearTimeline(settings, complaints),
    [settings, complaints]
  );

  const [selectedYear, setSelectedYear] = useState<number>(timeline.activeYear);

  useEffect(() => {
    if (!timeline.entries.some((e) => e.year === selectedYear)) {
      setSelectedYear(timeline.activeYear);
    }
  }, [timeline.entries, timeline.activeYear, selectedYear]);

  const selectedEntry: BipartitYearTimelineEntry = useMemo(
    () =>
      timeline.entries.find((e) => e.year === selectedYear) || timeline.entries[0],
    [timeline.entries, selectedYear]
  );

  const cumulativeTotals = useMemo(() => {
    return timeline.entries.reduce(
      (acc, entry) => ({
        total: acc.total + entry.totalCases,
        resolved: acc.resolved + entry.resolvedCases,
        mediasi: acc.mediasi + entry.mediasiCases,
        open: acc.open + entry.openCases,
      }),
      { total: 0, resolved: 0, mediasi: 0, open: 0 }
    );
  }, [timeline.entries]);

  const handleDownloadYearCsv = (entry: BipartitYearTimelineEntry) => {
    const summaryHeader = [
      'Tahun',
      'Status Siklus',
      'Total Kasus',
      'Diajukan',
      'Verifikasi',
      'Mediasi Bipartit',
      'Selesai',
      'Belum Selesai',
      'Tingkat Penyelesaian (%)',
      'Tanggal Arsip / Reset',
    ];
    const summaryRow = [
      entry.year,
      entry.isCurrentActiveYear ? 'Tahun Berjalan (Aktif)' : 'Arsip Tahunan',
      entry.totalCases,
      entry.byStatus.Diajukan,
      entry.byStatus.Verifikasi,
      entry.byStatus['Mediasi Bipartit'],
      entry.byStatus.Selesai,
      entry.openCases,
      entry.resolutionRatePct.toFixed(1),
      entry.isCurrentActiveYear ? timeline.lastResetAt || '-' : entry.archivedAt || '-',
    ];

    const caseHeader = [
      'No. Tiket',
      'Tanggal Pengajuan',
      'Tanggal Selesai',
      'Departemen',
      'Kategori',
      'Urgensi',
      'Subjek Kasus',
      'Pelapor',
      'Petugas Pendamping',
      'Status Akhir',
      'Catatan Penyelesaian',
    ];

    const caseRows =
      entry.cases.length > 0
        ? entry.cases.map((c) => [
            c.ticketNumber,
            c.createdAt,
            c.resolvedAt || '-',
            c.departmentName,
            c.category,
            c.urgency,
            c.subject,
            c.authorName || '-',
            c.assignedOfficer || 'Belum ditugaskan',
            c.status,
            c.resolutionNotes || '-',
          ])
        : [['-', '-', '-', '-', '-', '-', 'Belum ada kasus bipartit tercatat pada tahun ini', '-', '-', '-', '-']];

    const lines = [
      summaryHeader.map(csvSafeCell).join(','),
      summaryRow.map(csvSafeCell).join(','),
      '',
      caseHeader.map(csvSafeCell).join(','),
      ...caseRows.map((row) => row.map(csvSafeCell).join(',')),
    ].join('\n');

    const blob = new Blob([`\ufeff${lines}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `riwayat-bipartit-tahun-${entry.year}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const maxMonthlyCount = Math.max(
    1,
    ...(selectedEntry?.byMonth || []).map((m) => m.total)
  );

  return (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
      {/* Header & Annual Reset Policy */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <History className="h-4 w-4 text-blue-900" />
            <h2 className="text-base font-bold text-slate-900">
              Riwayat &amp; Rekap Tahunan Kasus Bipartit
            </h2>
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-900">
              Siklus Aktif: Tahun {timeline.activeYear}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            Jumlah kasus bipartit tahun berjalan otomatis direset menjadi <strong>0</strong> setiap tanggal 1 Januari (WIB). Seluruh catatan jumlah, kategori, distribusi bulanan, dan daftar kasus per tahun tersimpan rinci di arsip riwayat ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono">
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
            Reset terakhir: {timeline.lastResetAt || '-'}
          </span>
          {selectedEntry && (
            <button
              type="button"
              onClick={() => handleDownloadYearCsv(selectedEntry)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV Tahun {selectedEntry.year}
            </button>
          )}
        </div>
      </div>

      {/* Multi-Year Overview Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-4 py-3">Tahun</th>
              <th className="px-4 py-3">Siklus</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Diajukan</th>
              <th className="px-4 py-3 text-right">Verifikasi</th>
              <th className="px-4 py-3 text-right">Mediasi Bipartit</th>
              <th className="px-4 py-3 text-right">Selesai</th>
              <th className="px-4 py-3 text-right">Belum Selesai</th>
              <th className="px-4 py-3 text-right">Penyelesaian</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {timeline.entries.map((entry) => {
              const isSelected = entry.year === selectedEntry?.year;
              return (
                <tr
                  key={entry.year}
                  className={isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}
                >
                  <td className="px-4 py-3 font-mono font-bold text-slate-900 tabular-nums">
                    {entry.year}
                  </td>
                  <td className="px-4 py-3">
                    {entry.isCurrentActiveYear ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Aktif Berjalan
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        Arsip Tahunan
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {entry.totalCases}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                    {entry.byStatus.Diajukan}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-amber-700 tabular-nums">
                    {entry.byStatus.Verifikasi}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-blue-900 tabular-nums">
                    {entry.byStatus['Mediasi Bipartit']}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                    {entry.byStatus.Selesai}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                    {entry.openCases}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800 tabular-nums">
                    {entry.resolutionRatePct.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedYear(entry.year)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          isSelected
                            ? 'bg-blue-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Detail
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadYearCsv(entry)}
                        title={`Unduh CSV Detail Tahun ${entry.year}`}
                        className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-800">
            <tr>
              <td colSpan={2} className="px-4 py-2.5">
                Akumulasi Seluruh Tahun ({timeline.entries.length} Tahun Tercatat)
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                {cumulativeTotals.total}
              </td>
              <td colSpan={2} />
              <td className="px-4 py-2.5 text-right font-mono text-blue-900 tabular-nums">
                {cumulativeTotals.mediasi}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-emerald-700 tabular-nums">
                {cumulativeTotals.resolved}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                {cumulativeTotals.open}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                {cumulativeTotals.total > 0
                  ? ((cumulativeTotals.resolved / cumulativeTotals.total) * 100).toFixed(1)
                  : '0.0'}
                %
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Selected Year Detailed Breakdown */}
      {selectedEntry && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-slate-50/50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Rincian Detail Bipartit — {selectedEntry.periodLabel}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {selectedEntry.isCurrentActiveYear
                  ? `Data tahun aktif berjalan (dimulai dari 0 sejak reset ${timeline.lastResetAt || selectedEntry.year}).`
                  : `Diarsipkan pada ${selectedEntry.archivedAt} (${selectedEntry.resetReason}).`}
              </p>
            </div>

            {timeline.entries.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {timeline.entries.map((entry) => (
                  <button
                    key={`pick-${entry.year}`}
                    type="button"
                    onClick={() => setSelectedYear(entry.year)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors ${
                      entry.year === selectedEntry.year
                        ? 'border-blue-900 bg-blue-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {entry.year}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 12-Month Breakdown */}
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-blue-900" />
                Distribusi Bulanan Kasus Bipartit ({selectedEntry.year})
              </p>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Total: {selectedEntry.totalCases} · Selesai: {selectedEntry.resolvedCases}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
              {selectedEntry.byMonth.map((m) => {
                const heightPct = m.total > 0 ? Math.max(18, Math.round((m.total / maxMonthlyCount) * 100)) : 0;
                return (
                  <div
                    key={m.month}
                    className="flex flex-col items-center rounded-md border border-slate-100 bg-slate-50/70 p-2 text-center"
                  >
                    <span className="text-[11px] font-semibold text-slate-600">{m.label}</span>
                    <div className="my-1.5 flex h-10 w-full items-end justify-center gap-1">
                      <div
                        className="w-2.5 rounded-t-xs bg-blue-900/80 transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${m.label}: ${m.total} kasus masuk`}
                      />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {m.total}
                    </span>
                    <span className="font-mono text-[10px] text-emerald-700 tabular-nums">
                      {m.resolved} sls
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Status, Category, Department Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Status & Urgensi */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Clock className="h-3.5 w-3.5 text-blue-900" />
                Tahap &amp; Urgensi
              </p>
              <div className="divide-y divide-slate-100 text-xs">
                {(
                  [
                    ['Diajukan', selectedEntry.byStatus.Diajukan],
                    ['Verifikasi', selectedEntry.byStatus.Verifikasi],
                    ['Mediasi Bipartit', selectedEntry.byStatus['Mediasi Bipartit']],
                    ['Selesai', selectedEntry.byStatus.Selesai],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between py-1.5">
                    <span className="text-slate-700">{label}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {val} kasus
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-100 pt-2.5 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-red-800">
                  Mendesak: {selectedEntry.byUrgency.Mendesak}
                </span>
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-amber-800">
                  Tinggi: {selectedEntry.byUrgency.Tinggi}
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700">
                  Normal: {selectedEntry.byUrgency.Normal}
                </span>
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                Kategori Kasus
              </p>
              <div className="divide-y divide-slate-100 text-xs">
                {selectedEntry.byCategory.map((cat) => (
                  <div key={cat.category} className="flex items-center justify-between py-1.5">
                    <span className="text-slate-700">{cat.category}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      <strong className="text-slate-900">{cat.total}</strong> ({cat.resolved} selesai)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Department Breakdown */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                Departemen Terkait
              </p>
              {selectedEntry.byDepartment.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Belum ada kasus bipartit per departemen pada tahun {selectedEntry.year}.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs pr-1">
                  {selectedEntry.byDepartment.map((dept) => (
                    <div
                      key={dept.departmentId || dept.departmentName}
                      className="flex items-center justify-between py-1.5"
                    >
                      <span className="truncate pr-2 text-slate-700">{dept.departmentName}</span>
                      <span className="shrink-0 font-mono text-slate-600 tabular-nums">
                        <strong className="text-slate-900">{dept.total}</strong> ({dept.resolved} selesai)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Case-by-case Detailed Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800">
              Daftar Rinci Kasus Bipartit Tahun {selectedEntry.year} ({selectedEntry.cases.length} Tiket)
            </div>
            {selectedEntry.cases.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Data kasus bipartit tahun {selectedEntry.year} saat ini kosong (0 kasus). Setiap pengaduan baru yang masuk akan otomatis tercatat di sini dan diarsipkan saat pergantian tahun.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">No. Tiket</th>
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">Departemen</th>
                    <th className="px-4 py-2.5">Kategori &amp; Urgensi</th>
                    <th className="px-4 py-2.5">Subjek &amp; Catatan</th>
                    <th className="px-4 py-2.5">Pendamping</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedEntry.cases.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-mono font-semibold text-blue-900 whitespace-nowrap">
                        {c.ticketNumber}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap tabular-nums">
                        <div>{c.createdAt}</div>
                        {c.resolvedAt && (
                          <div className="text-[10px] text-emerald-700">Sls: {c.resolvedAt}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{c.departmentName}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-800">{c.category}</div>
                        <div className="text-[11px] text-slate-500">{c.urgency}</div>
                      </td>
                      <td className="px-4 py-2.5 max-w-xs">
                        <div className="font-semibold text-slate-900">{c.subject}</div>
                        {c.resolutionNotes && (
                          <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                            {c.resolutionNotes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {c.assignedOfficer || <span className="text-slate-400">-</span>}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            c.status === 'Selesai'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : c.status === 'Mediasi Bipartit'
                                ? 'bg-blue-50 text-blue-900 border border-blue-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
