import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AdminOverviewResponse, api, isProtectedDownloadUrl } from '../../lib/api';
import { safeHrefUrl } from '../../lib/assetUrl';
import { todayJakartaIso } from '../../lib/jakartaTime';
import {
  PkbClause,
  PkbClauseChangeType,
  PkbClauseTopic,
  PkbPeriod,
  PkbPeriodStatus,
} from '../../types/spm';

interface AdminPkbPeriodsPanelProps {
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

const PKB_STATUSES: PkbPeriodStatus[] = ['Berlaku', 'Draf Perundingan', 'Arsip'];
const PKB_TOPICS: PkbClauseTopic[] = [
  'Upah & Lembur',
  'Kesejahteraan & Shift',
  'K3 & CPOB',
  'Cuti & Hak Normatif',
  'Bipartit & Advokasi',
];
const PKB_CHANGE_TYPES: PkbClauseChangeType[] = ['Tetap', 'Diperbarui', 'Baru'];

interface ClauseDraft {
  id: string;
  code: string;
  topic: PkbClauseTopic;
  title: string;
  summary: string;
  pointsText: string;
  changeType: PkbClauseChangeType;
  changeNote: string;
}

function createEmptyClauseDraft(): ClauseDraft {
  return {
    id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code: '',
    topic: 'Upah & Lembur',
    title: '',
    summary: '',
    pointsText: '',
    changeType: 'Diperbarui',
    changeNote: '',
  };
}

function toClauseDrafts(clauses: PkbClause[], asClone = false): ClauseDraft[] {
  return clauses.map((c, idx) => ({
    id: asClone ? `cl-${Date.now()}-${idx}` : c.id,
    code: c.code,
    topic: c.topic,
    title: c.title,
    summary: c.summary,
    pointsText: (c.points || []).join('\n'),
    changeType: asClone ? 'Tetap' : c.changeType,
    changeNote: asClone ? '' : c.changeNote || '',
  }));
}

export const AdminPkbPeriodsPanel: React.FC<AdminPkbPeriodsPanelProps> = ({ data, onRefresh }) => {
  const periods = useMemo(
    () =>
      [...(data.pkbPeriods || [])].sort(
        (a, b) => b.startYear - a.startYear || a.orderIndex - b.orderIndex
      ),
    [data.pkbPeriods]
  );

  const todayIso = todayJakartaIso();
  const newestEndYear = periods[0]?.endYear || 2028;

  const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);
  const [periodLabel, setPeriodLabel] = useState(`${newestEndYear}–${newestEndYear + 2}`);
  const [title, setTitle] = useState(
    `Perjanjian Kerja Bersama (PKB) Periode ${newestEndYear}–${newestEndYear + 2}`
  );
  const [startYear, setStartYear] = useState<number>(newestEndYear);
  const [endYear, setEndYear] = useState<number>(newestEndYear + 2);
  const [status, setStatus] = useState<PkbPeriodStatus>('Draf Perundingan');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(`${newestEndYear}-07-01`);
  const [summary, setSummary] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [linkedDocumentId, setLinkedDocumentId] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [memberOnlyDocument, setMemberOnlyDocument] = useState(false);
  const [clauses, setClauses] = useState<ClauseDraft[]>([createEmptyClauseDraft()]);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const resetForm = (baseYear = newestEndYear) => {
    setEditingPeriodId(null);
    setPeriodLabel(`${baseYear}–${baseYear + 2}`);
    setTitle(`Perjanjian Kerja Bersama (PKB) Periode ${baseYear}–${baseYear + 2}`);
    setStartYear(baseYear);
    setEndYear(baseYear + 2);
    setStatus('Draf Perundingan');
    setRegistrationNumber('');
    setEffectiveDate(`${baseYear}-07-01`);
    setSummary('');
    setHighlightsText('');
    setLinkedDocumentId('');
    setAttachmentUrl('');
    setAttachmentName('');
    setMemberOnlyDocument(false);
    setClauses([createEmptyClauseDraft()]);
  };

  const startEdit = (period: PkbPeriod) => {
    setEditingPeriodId(period.id);
    setPeriodLabel(period.periodLabel);
    setTitle(period.title);
    setStartYear(period.startYear);
    setEndYear(period.endYear);
    setStatus(period.status);
    setRegistrationNumber(period.registrationNumber || '');
    setEffectiveDate(period.effectiveDate || todayIso);
    setSummary(period.summary);
    setHighlightsText((period.highlightChanges || []).join('\n'));
    setLinkedDocumentId(period.linkedDocumentId || '');
    setAttachmentUrl(period.attachmentUrl || '');
    setAttachmentName(period.attachmentName || '');
    setMemberOnlyDocument(Boolean(period.memberOnlyDocument));
    setClauses(
      period.clauses.length > 0 ? toClauseDrafts(period.clauses, false) : [createEmptyClauseDraft()]
    );
    setErrorMsg('');
    setNoticeMsg('');
  };

  const startDuplicateNextPeriod = (source: PkbPeriod) => {
    const nextStart = source.endYear;
    const nextEnd = source.endYear + Math.max(1, source.endYear - source.startYear || 2);
    setEditingPeriodId(null);
    setPeriodLabel(`${nextStart}–${nextEnd}`);
    setTitle(`Perjanjian Kerja Bersama (PKB) Periode ${nextStart}–${nextEnd}`);
    setStartYear(nextStart);
    setEndYear(nextEnd);
    setStatus('Draf Perundingan');
    setRegistrationNumber('');
    setEffectiveDate(`${nextStart}-07-01`);
    setSummary(
      `Rancangan dan pembaruan Perjanjian Kerja Bersama (PKB) periode ${nextStart}–${nextEnd} melanjutkan ketentuan pokok dari periode ${source.periodLabel}.`
    );
    setHighlightsText('');
    setLinkedDocumentId('');
    setAttachmentUrl('');
    setAttachmentName('');
    setMemberOnlyDocument(Boolean(source.memberOnlyDocument));
    setClauses(
      source.clauses.length > 0 ? toClauseDrafts(source.clauses, true) : [createEmptyClauseDraft()]
    );
    setErrorMsg('');
    setNoticeMsg(
      `Menyiapkan draf periode baru ${nextStart}–${nextEnd} dengan ${source.clauses.length} pasal disalin dari ${source.periodLabel}. Silakan sesuaikan lalu simpan.`
    );
  };

  const handleCopyClausesFrom = (sourceId: string) => {
    const source = periods.find((p) => p.id === sourceId);
    if (!source) return;
    setClauses(
      source.clauses.length > 0 ? toClauseDrafts(source.clauses, true) : [createEmptyClauseDraft()]
    );
    setNoticeMsg(`Berhasil menyalin ${source.clauses.length} pasal dari periode ${source.periodLabel}.`);
    setErrorMsg('');
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg('Ukuran berkas lampiran PKB maksimal 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentUrl(reader.result);
        setAttachmentName(file.name);
        setErrorMsg('');
      }
    };
    reader.onerror = () => setErrorMsg('Gagal membaca berkas lampiran PKB.');
    reader.readAsDataURL(file);
  };

  const updateClause = (id: string, patch: Partial<ClauseDraft>) => {
    setClauses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeClause = (id: string) => {
    setClauses((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');

    const normalizedClauses: PkbClause[] = clauses
      .map((c) => ({
        id: c.id,
        code: c.code.trim(),
        topic: c.topic,
        title: c.title.trim(),
        summary: c.summary.trim(),
        points: c.pointsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        changeType: c.changeType,
        ...(c.changeNote.trim() ? { changeNote: c.changeNote.trim() } : {}),
      }))
      .filter((c) => c.code || c.title || c.summary);

    for (let i = 0; i < normalizedClauses.length; i++) {
      const c = normalizedClauses[i];
      if (!c.code || !c.title || !c.summary) {
        setErrorMsg(`Pasal ke-${i + 1}: kode pasal, judul, dan ringkasan isi wajib dilengkapi.`);
        return;
      }
    }

    const highlightChanges = highlightsText
      .split('\n')
      .map((h) => h.trim())
      .filter(Boolean);

    const payload = {
      periodLabel: periodLabel.trim(),
      title: title.trim(),
      startYear: Number(startYear),
      endYear: Number(endYear),
      status,
      registrationNumber: registrationNumber.trim(),
      effectiveDate: effectiveDate.trim() || undefined,
      summary: summary.trim(),
      highlightChanges,
      linkedDocumentId: linkedDocumentId.trim(),
      attachmentUrl: attachmentUrl.trim(),
      attachmentName: attachmentName.trim(),
      memberOnlyDocument,
      clauses: normalizedClauses,
    };

    try {
      setBusy(true);
      if (editingPeriodId) {
        await api.adminUpdatePkbPeriod(editingPeriodId, payload);
        await onRefresh();
        resetForm();
        setNoticeMsg(`Periode PKB "${payload.periodLabel}" berhasil diperbarui.`);
      } else {
        await api.adminCreatePkbPeriod(payload);
        await onRefresh();
        resetForm(Number(payload.endYear) || newestEndYear + 2);
        setNoticeMsg(`Periode PKB baru "${payload.periodLabel}" berhasil ditambahkan.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan periode PKB.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatus = async (period: PkbPeriod, nextStatus: PkbPeriodStatus) => {
    setErrorMsg('');
    setNoticeMsg('');
    try {
      setBusy(true);
      await api.adminUpdatePkbPeriod(period.id, { status: nextStatus });
      await onRefresh();
      setNoticeMsg(`Status periode PKB ${period.periodLabel} diubah menjadi "${nextStatus}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status periode PKB.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (period: PkbPeriod) => {
    setErrorMsg('');
    setNoticeMsg('');
    try {
      setBusy(true);
      await api.adminDeletePkbPeriod(period.id);
      await onRefresh();
      if (editingPeriodId === period.id) resetForm();
      setConfirmDeleteId(null);
      setNoticeMsg(`Periode PKB ${period.periodLabel} berhasil dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus periode PKB.');
    } finally {
      setBusy(false);
    }
  };

  const activeCount = periods.filter((p) => p.status === 'Berlaku').length;
  const draftCount = periods.filter((p) => p.status === 'Draf Perundingan').length;
  const totalClauses = periods.reduce((acc, p) => acc + (p.clauses?.length || 0), 0);

  return (
    <div className="space-y-6">
      {noticeMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          {noticeMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Periode PKB</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">{periods.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Status Berlaku</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Draf Perundingan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">{draftCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Pasal Ketenagakerjaan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-900 tabular-nums">{totalClauses}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Left */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start"
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingPeriodId ? `Edit Periode PKB (${periodLabel})` : 'Tambah Periode PKB Baru'}
              </h2>
              <p className="text-xs text-slate-500">
                Kelola siklus PKB 2024–2026, 2026–2028, 2028–2030, dan periode berikutnya agar langsung tampil di halaman Info Ketenagakerjaan.
              </p>
            </div>
            {editingPeriodId && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Label Periode <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder="2028–2030"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tahun Mulai</label>
              <input
                type="number"
                required
                min={2000}
                max={2100}
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tahun Berakhir</label>
              <input
                type="number"
                required
                min={2000}
                max={2110}
                value={endYear}
                onChange={(e) => setEndYear(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-900 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Judul Resmi Periode PKB <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Perjanjian Kerja Bersama (PKB) Periode 2028–2030"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Status Periode</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PkbPeriodStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              >
                {PKB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Berlaku Sejak</label>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">No. Pencatatan Disnaker</label>
              <input
                type="text"
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                placeholder="KEP.../HIJ/PKB/2028"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Ringkasan Periode PKB <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Jelaskan garis besar kesepakatan, pembaruan upah/tunjangan, K3, dan ketentuan periode ini..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Sorotan Pembaruan Utama (1 baris = 1 poin)
            </label>
            <textarea
              rows={3}
              value={highlightsText}
              onChange={(e) => setHighlightsText(e.target.value)}
              placeholder={'Penyesuaian tunjangan shift malam...\nMCU Toksikologi berkala...'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed focus:border-blue-900 focus:outline-hidden"
            />
          </div>

          {/* Tautan Dokumen Resmi */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs font-bold text-slate-800">Naskah &amp; Lampiran Resmi PKB</p>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Tautkan dari Arsip Dokumen Resmi (Opsional)
              </label>
              <select
                value={linkedDocumentId}
                onChange={(e) => setLinkedDocumentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              >
                <option value="">-- Tidak menautkan dokumen arsip --</option>
                {(data.documents || []).map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    [{doc.category}] {doc.title} ({doc.version})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Nama berkas (mis. PKB-2028-2030.pdf)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
              <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5" />
                Unggah Berkas (Maks 3 MB)
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,image/*"
                  onChange={handleUploadAttachment}
                  className="hidden"
                />
              </label>
            </div>

            <input
              type="text"
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
              placeholder="Atau tempel tautan dokumen https://... / data URL"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
            />

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={memberOnlyDocument}
                onChange={(e) => setMemberOnlyDocument(e.target.checked)}
                className="rounded border-slate-300 text-blue-900"
              />
              Batasi unduhan berkas naskah PKB khusus anggota yang sudah login
            </label>
          </div>

          {/* Clauses Editor */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Daftar Pasal &amp; Ketentuan ({clauses.length})
                </p>
                <p className="text-[11px] text-slate-500">
                  Isi pasal kunci per topik ketenagakerjaan serta penanda pembaruan antar periode.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {periods.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleCopyClausesFrom(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700"
                  >
                    <option value="">Salin pasal dari periode...</option>
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        PKB {p.periodLabel} ({p.clauses.length} pasal)
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setClauses((prev) => [...prev, createEmptyClauseDraft()])}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" />
                  Tambah Pasal
                </button>
              </div>
            </div>

            <div className="space-y-3 max-h-[34rem] overflow-y-auto pr-1">
              {clauses.map((clause, idx) => (
                <div
                  key={clause.id}
                  className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-blue-900">
                      Pasal #{idx + 1}
                    </span>
                    {clauses.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeClause(clause.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        Hapus
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={clause.code}
                      onChange={(e) => updateClause(clause.id, { code: e.target.value })}
                      placeholder="Kode (PKB Pasal 18–20)"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                    />
                    <select
                      value={clause.topic}
                      onChange={(e) =>
                        updateClause(clause.id, { topic: e.target.value as PkbClauseTopic })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                    >
                      {PKB_TOPICS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <select
                      value={clause.changeType}
                      onChange={(e) =>
                        updateClause(clause.id, {
                          changeType: e.target.value as PkbClauseChangeType,
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                    >
                      {PKB_CHANGE_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          Status: {ct}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    value={clause.title}
                    onChange={(e) => updateClause(clause.id, { title: e.target.value })}
                    placeholder="Judul pasal atau panduan ketenagakerjaan"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium focus:border-blue-900 focus:outline-hidden"
                  />

                  <textarea
                    rows={2}
                    value={clause.summary}
                    onChange={(e) => updateClause(clause.id, { summary: e.target.value })}
                    placeholder="Ringkasan ketentuan pasal..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  />

                  {clause.changeType !== 'Tetap' && (
                    <input
                      type="text"
                      value={clause.changeNote}
                      onChange={(e) => updateClause(clause.id, { changeNote: e.target.value })}
                      placeholder="Catatan pembaruan dibanding periode sebelumnya..."
                      className="w-full rounded-lg border border-emerald-200 bg-emerald-50/40 px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-hidden"
                    />
                  )}

                  <textarea
                    rows={2}
                    value={clause.pointsText}
                    onChange={(e) => updateClause(clause.id, { pointsText: e.target.value })}
                    placeholder="Poin ketentuan teknis (1 baris = 1 poin)"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-blue-900 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-50"
          >
            {busy
              ? 'Menyimpan Periode PKB...'
              : editingPeriodId
                ? `Simpan Perubahan Periode ${periodLabel}`
                : `Terbitkan Periode PKB ${periodLabel}`}
          </button>
        </form>

        {/* Right List */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">
              Daftar Periode PKB Terdaftar ({periods.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Urutan tampil otomatis mengikuti tahun terbaru ke arsip lama dan langsung sinkron ke halaman Informasi Ketenagakerjaan &amp; PKB.
            </p>
          </div>

          {periods.map((period) => {
            const isConfirming = confirmDeleteId === period.id;
            const safeUrl = period.attachmentUrl ? safeHrefUrl(period.attachmentUrl) : '#';

            return (
              <div
                key={period.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span
                        className={`font-semibold ${
                          period.status === 'Berlaku'
                            ? 'text-emerald-700'
                            : period.status === 'Draf Perundingan'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {period.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-blue-900">
                        {period.periodLabel}
                      </span>
                      {period.effectiveDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Calendar className="h-3 w-3" />
                            {period.effectiveDate}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3 w-3" />
                        {period.clauses.length} Pasal
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{period.title}</h3>
                    {period.registrationNumber && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        No. Pencatatan: {period.registrationNumber}
                      </p>
                    )}
                  </div>

                  {safeUrl !== '#' &&
                    (isProtectedDownloadUrl(period.attachmentUrl) ? (
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMsg('');
                          try {
                            await api.downloadProtectedFile(
                              period.attachmentUrl!,
                              period.attachmentName || `PKB-${period.periodLabel}.pdf`
                            );
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error ? err.message : 'Gagal mengunduh lampiran PKB.'
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="h-3 w-3" />
                        Lampiran
                      </button>
                    ) : (
                      <a
                        href={safeUrl}
                        download={period.attachmentName || `PKB-${period.periodLabel}.txt`}
                        target={/^https?:\/\//i.test(safeUrl) ? '_blank' : undefined}
                        rel={/^https?:\/\//i.test(safeUrl) ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="h-3 w-3" />
                        Lampiran
                      </a>
                    ))}
                </div>

                <p className="text-xs leading-relaxed text-slate-600">{period.summary}</p>

                {period.highlightChanges && period.highlightChanges.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-700">
                    <p className="font-semibold text-slate-800">Sorotan Perubahan:</p>
                    <ul className="mt-1 space-y-1">
                      {period.highlightChanges.slice(0, 3).map((hl, i) => (
                        <li key={i}>· {hl}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(period)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-50"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit Periode &amp; Pasal
                    </button>
                    <button
                      type="button"
                      onClick={() => startDuplicateNextPeriod(period)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3 w-3" />
                      Buat Periode Lanjutan
                    </button>
                    {period.status !== 'Berlaku' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQuickStatus(period, 'Berlaku')}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" />
                        Set Berlaku
                      </button>
                    )}
                    {period.status === 'Berlaku' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQuickStatus(period, 'Arsip')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <FileText className="h-3 w-3" />
                        Arsipkan
                      </button>
                    )}
                  </div>

                  {periods.length > 1 && (
                    isConfirming ? (
                      <div className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(period)}
                          className="font-bold text-red-700 hover:underline disabled:opacity-50"
                        >
                          Konfirmasi Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-slate-600 hover:text-slate-900"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(period.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Hapus
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
