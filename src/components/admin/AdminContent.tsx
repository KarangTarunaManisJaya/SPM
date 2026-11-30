import React, { useEffect, useState } from 'react';
import {
  Trash2,
  Pencil,
  ImagePlus,
  FileText,
  Paperclip,
  Star,
  MapPin,
  Building2,
  Link2,
  Download,
  Search,
  X,
  Eye,
  EyeOff,
  Images,
  Upload,
  Check,
  Copy,
  LayoutGrid,
  List,
  AlertTriangle,
  ExternalLink,
  Vote,
  Users,
  CheckCircle2,
  Clock,
  Lock,
  Unlock,
  RotateCcw,
  Plus,
  ShieldCheck,
  RefreshCw,
  Calendar,
} from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { safeHrefUrl } from '../../lib/assetUrl';
import {
  EventCategory,
  MediaAsset,
  NewsArticle,
  NewsAttachment,
  NewsCategory,
  Poll,
  PollCategory,
} from '../../types/spm';

const POLL_CATEGORIES: PollCategory[] = [
  'Kebijakan & PKB',
  'Kesejahteraan & K3',
  'Pemilihan Pengurus',
  'Musyawarah & Agenda',
  'Umum',
];

function sanitizeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

type AdminContentMode = 'voting' | 'kegiatan' | 'dokumen' | 'berita' | 'media' | 'pengumuman';

interface AdminContentProps {
  mode: AdminContentMode;
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
  onSwitchMode?: (mode: AdminContentMode) => void;
}

export const AdminContent: React.FC<AdminContentProps> = ({ mode, data, onRefresh, onSwitchMode }) => {
  // Voting (detailed management)
  const [editingPollId, setEditingPollId] = useState<string | null>(null);
  const [pollTitle, setPollTitle] = useState('');
  const [pollDesc, setPollDesc] = useState('');
  const [pollCategory, setPollCategory] = useState<PollCategory>('Kebijakan & PKB');
  const [pollDeadline, setPollDeadline] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [pollDeptId, setPollDeptId] = useState('all');
  const [pollQuorum, setPollQuorum] = useState(50);
  const [pollAnonymous, setPollAnonymous] = useState(true);
  const [pollAllowChange, setPollAllowChange] = useState(false);
  const [pollOptionDrafts, setPollOptionDrafts] = useState<
    Array<{ id?: string; label: string; votes?: number }>
  >([{ label: '' }, { label: '' }]);
  const [pollSearch, setPollSearch] = useState('');
  const [pollStatusFilter, setPollStatusFilter] = useState<'all' | 'active' | 'closed' | 'expired'>('all');
  const [pollCatFilter, setPollCatFilter] = useState<'Semua' | PollCategory>('Semua');
  const [expandedVoterPollId, setExpandedVoterPollId] = useState<string | null>(null);
  const [confirmResetPollId, setConfirmResetPollId] = useState<string | null>(null);
  const [confirmDeletePollId, setConfirmDeletePollId] = useState<string | null>(null);

  // Event
  const [evTitle, setEvTitle] = useState('');
  const [evCat, setEvCat] = useState<EventCategory>('Rapat Anggota');
  const [evDate, setEvDate] = useState('2026-12-20');
  const [evTime, setEvTime] = useState('09:00 – 12:00 WIB');
  const [evLoc, setEvLoc] = useState('Aula Gedung Diklat');
  const [evQuota, setEvQuota] = useState(100);
  const [evDesc, setEvDesc] = useState('');

  // Document
  const [docTitle, setDocTitle] = useState('');
  const [docCat, setDocCat] = useState('Notulen Rapat');
  const [docVer, setDocVer] = useState('v1.0');
  const [docSum, setDocSum] = useState('');
  const [docMemberOnly, setDocMemberOnly] = useState(true);

  // News (detailed management)
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCat, setNewsCat] = useState<NewsCategory>('Berita Organisasi');
  const [newsSum, setNewsSum] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsAuthor, setNewsAuthor] = useState('');
  const [newsSource, setNewsSource] = useState('');
  const [newsLocation, setNewsLocation] = useState('');
  const [newsDeptScope, setNewsDeptScope] = useState('Seluruh Departemen (24 Unit)');
  const [newsPublishedAt, setNewsPublishedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [newsTagsInput, setNewsTagsInput] = useState('');
  const [newsImageUrl, setNewsImageUrl] = useState('');
  const [newsImageCaption, setNewsImageCaption] = useState('');
  const [newsGalleryUrls, setNewsGalleryUrls] = useState<string[]>([]);
  const [newsAttachments, setNewsAttachments] = useState<NewsAttachment[]>([]);
  const [newsFeatured, setNewsFeatured] = useState(false);
  const [newsStatus, setNewsStatus] = useState<'published' | 'draft'>('published');
  const [docLinkName, setDocLinkName] = useState('');
  const [docLinkUrl, setDocLinkUrl] = useState('');
  const [newsSearch, setNewsSearch] = useState('');
  const [newsFilterCat, setNewsFilterCat] = useState<'Semua' | NewsCategory>('Semua');
  const [newsFilterStatus, setNewsFilterStatus] = useState<'all' | 'published' | 'draft'>('all');

  // Media Gallery
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'photo' | 'document'>('all');
  const [mediaUsageFilter, setMediaUsageFilter] = useState<'all' | 'used' | 'unused'>('all');
  const [mediaSort, setMediaSort] = useState<'newest' | 'oldest' | 'name' | 'size'>('newest');
  const [mediaLayout, setMediaLayout] = useState<'grid' | 'list'>('grid');
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [confirmBulkMode, setConfirmBulkMode] = useState<'none' | 'selected' | 'all-unused'>('none');
  const [confirmDeleteSingleId, setConfirmDeleteSingleId] = useState<string | null>(null);
  const [previewMediaAsset, setPreviewMediaAsset] = useState<MediaAsset | null>(null);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});
  const [showUrlUploadForm, setShowUrlUploadForm] = useState(false);
  const [mediaUrlName, setMediaUrlName] = useState('');
  const [mediaUrlValue, setMediaUrlValue] = useState('');
  const [mediaUrlKind, setMediaUrlKind] = useState<'photo' | 'document'>('photo');
  const [mediaUrlCaption, setMediaUrlCaption] = useState('');
  const [copiedMediaId, setCopiedMediaId] = useState<string | null>(null);

  // Announcement
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPriority, setAnnPriority] = useState<'penting' | 'reguler'>('penting');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setNoticeMsg('');
    setConfirmBulkMode('none');
    setConfirmDeleteSingleId(null);
    setConfirmResetPollId(null);
    setConfirmDeletePollId(null);
    setExpandedVoterPollId(null);
  }, [mode]);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Gagal membaca berkas.'));
      };
      reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
      reader.readAsDataURL(file);
    });

  const feedbackBanner = (
    <>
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
    </>
  );

  const runAction = async (fn: () => Promise<void>, successText: string, fallbackError: string) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await fn();
      setNoticeMsg(successText);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : fallbackError);
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'voting') {
    const todayIso = new Date().toISOString().slice(0, 10);

    const resetPollForm = () => {
      setEditingPollId(null);
      setPollTitle('');
      setPollDesc('');
      setPollCategory('Kebijakan & PKB');
      setPollDeadline(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
      setPollDeptId('all');
      setPollQuorum(50);
      setPollAnonymous(true);
      setPollAllowChange(false);
      setPollOptionDrafts([{ label: '' }, { label: '' }]);
    };

    const startEditPoll = (poll: Poll) => {
      setEditingPollId(poll.id);
      setPollTitle(poll.title);
      setPollDesc(poll.description);
      setPollCategory(poll.category || 'Umum');
      setPollDeadline(poll.deadline || todayIso);
      setPollDeptId(poll.targetDepartmentId || 'all');
      setPollQuorum(poll.quorumTarget ?? 0);
      setPollAnonymous(poll.anonymous !== false);
      setPollAllowChange(Boolean(poll.allowChangeVote));
      setPollOptionDrafts(
        poll.options.length >= 2
          ? poll.options.map((o) => ({ id: o.id, label: o.label, votes: o.votes }))
          : [{ label: '' }, { label: '' }]
      );
      setErrorMsg('');
      setNoticeMsg('');
    };

    const handleSubmitPoll = async (e: React.FormEvent) => {
      e.preventDefault();
      const cleanTitle = pollTitle.trim();
      if (!cleanTitle) {
        setErrorMsg('Judul voting tidak boleh kosong.');
        return;
      }
      const cleanedOptions = pollOptionDrafts
        .map((o) => ({ id: o.id, label: o.label.trim() }))
        .filter((o) => o.label.length > 0);

      if (cleanedOptions.length < 2) {
        setErrorMsg('Minimal harus terdapat 2 opsi pilihan voting yang terisi.');
        return;
      }
      const seenLabels = new Set<string>();
      for (const opt of cleanedOptions) {
        const key = opt.label.toLowerCase();
        if (seenLabels.has(key)) {
          setErrorMsg(`Opsi pilihan "${opt.label}" duplikat. Gunakan label yang berbeda untuk setiap opsi.`);
          return;
        }
        seenLabels.add(key);
      }

      if (editingPollId) {
        await runAction(
          async () => {
            await api.adminUpdatePoll(editingPollId, {
              title: pollTitle.trim(),
              description: pollDesc.trim(),
              category: pollCategory,
              deadline: pollDeadline,
              targetDepartmentId: pollDeptId,
              quorumTarget: Math.max(0, Number(pollQuorum) || 0),
              anonymous: pollAnonymous,
              allowChangeVote: pollAllowChange,
              options: cleanedOptions,
            });
            resetPollForm();
          },
          'Konfigurasi dan opsi voting berhasil diperbarui.',
          'Gagal memperbarui voting.'
        );
      } else {
        await runAction(
          async () => {
            await api.adminCreatePoll({
              title: pollTitle.trim(),
              description: pollDesc.trim(),
              category: pollCategory,
              deadline: pollDeadline,
              targetDepartmentId: pollDeptId,
              quorumTarget: Math.max(0, Number(pollQuorum) || 0),
              anonymous: pollAnonymous,
              allowChangeVote: pollAllowChange,
              options: cleanedOptions.map((o) => o.label),
            });
            resetPollForm();
          },
          'Voting baru berhasil diterbitkan.',
          'Gagal menerbitkan voting.'
        );
      }
    };

    const exportPollCsv = (poll: Poll) => {
      const total = poll.options.reduce((s, o) => s + o.votes, 0);
      const deptName =
        !poll.targetDepartmentId || poll.targetDepartmentId === 'all'
          ? 'Semua Anggota'
          : data.departments.find((d) => d.id === poll.targetDepartmentId)?.name || poll.targetDepartmentId;

      const rows = [
        ['Judul Voting', 'Kategori', 'Sasaran', 'Status', 'Batas Waktu', 'Target Kuorum', 'Opsi Pilihan', 'Jumlah Suara', 'Persentase (%)'],
        ...poll.options.map((opt) => {
          const pct = total > 0 ? ((opt.votes / total) * 100).toFixed(1) : '0.0';
          return [
            poll.title,
            poll.category || 'Umum',
            deptName,
            poll.active ? (poll.deadline < todayIso ? 'Kedaluwarsa' : 'Aktif') : 'Ditutup',
            poll.deadline,
            String(poll.quorumTarget || 0),
            opt.label,
            String(opt.votes),
            pct,
          ];
        }),
        ['TOTAL PARTISIPASI', '', '', '', '', '', '', String(total), total > 0 ? '100.0' : '0.0'],
      ];

      const csv = rows.map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hasil-voting-${poll.id}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNoticeMsg(`Rekap hasil "${poll.title}" berhasil diunduh ke format CSV.`);
    };

    const totalPolls = data.polls.length;
    const activePollsCount = data.polls.filter(
      (p) => p.active && (!p.deadline || p.deadline >= todayIso)
    ).length;
    const closedOrExpiredCount = data.polls.filter(
      (p) => !p.active || (Boolean(p.deadline) && p.deadline < todayIso)
    ).length;
    const totalVotesCast = data.polls.reduce(
      (sum, p) => sum + p.options.reduce((acc, o) => acc + o.votes, 0),
      0
    );

    const filteredPolls = data.polls.filter((p) => {
      const isExpired = Boolean(p.deadline && p.deadline < todayIso);
      if (pollStatusFilter === 'active' && (!p.active || isExpired)) return false;
      if (pollStatusFilter === 'closed' && p.active) return false;
      if (pollStatusFilter === 'expired' && !isExpired) return false;
      if (pollCatFilter !== 'Semua' && (p.category || 'Umum') !== pollCatFilter) return false;

      if (pollSearch.trim()) {
        const q = pollSearch.toLowerCase();
        const matchTitle = p.title.toLowerCase().includes(q);
        const matchDesc = p.description.toLowerCase().includes(q);
        const matchOpt = p.options.some((o) => o.label.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchOpt) return false;
      }
      return true;
    });

    const visibleMemberById = new Map(
      data.users
        .filter((u) => u.id !== 'usr-superadmin' && u.username?.toLowerCase() !== 'administrator')
        .map((u) => [u.id, u])
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Manajemen Voting dan Polling</h1>
            <p className="text-sm text-slate-500">
              Atur kategori, target departemen, kuorum partisipasi, kerahasiaan suara, dan ekspor rekapitulasi hasil.
            </p>
          </div>
        </div>

        {feedbackBanner}

        {/* KPI Ringkasan Voting */}
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-4">
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Agenda Voting</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">{totalPolls}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">Seluruh polling terdaftar</p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Aktif Berjalan</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{activePollsCount}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">Terbuka &amp; belum kedaluwarsa</p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Ditutup / Kedaluwarsa</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-700 tabular-nums">{closedOrExpiredCount}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">Selesai atau melewati batas</p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Suara Masuk</p>
            <p className="mt-1 font-mono text-2xl font-bold text-blue-900 tabular-nums">
              {totalVotesCast.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Akumulasi seluruh pilihan</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Form Buat / Edit Voting */}
          <form
            onSubmit={handleSubmitPoll}
            className="lg:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Vote className="h-4 w-4 text-blue-900" />
                <h2 className="text-base font-bold text-slate-900">
                  {editingPollId ? 'Edit Konfigurasi Voting' : 'Buat Voting Baru'}
                </h2>
              </div>
              {editingPollId && (
                <button
                  type="button"
                  onClick={resetPollForm}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Batal Edit
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Judul Voting / Pemilihan</label>
              <input
                type="text"
                required
                value={pollTitle}
                onChange={(e) => setPollTitle(e.target.value)}
                placeholder="Contoh: Persetujuan Jadwal Libur Bersama 2027"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Deskripsi &amp; Konteks</label>
              <textarea
                rows={2}
                value={pollDesc}
                onChange={(e) => setPollDesc(e.target.value)}
                placeholder="Jelaskan tujuan, latar belakang, atau ketentuan pemungutan suara..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kategori Voting</label>
                <select
                  value={pollCategory}
                  onChange={(e) => setPollCategory(e.target.value as PollCategory)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  {POLL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Batas Waktu (Deadline)</label>
                <input
                  type="date"
                  required
                  value={pollDeadline}
                  onChange={(e) => setPollDeadline(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Sasaran Pemilih</label>
                <select
                  value={pollDeptId}
                  onChange={(e) => setPollDeptId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="all">Semua Departemen (Seluruh Anggota)</option>
                  {data.departments
                    .filter((d) => d.active)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        Khusus {d.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Target Kuorum (Suara)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={pollQuorum}
                  onChange={(e) => setPollQuorum(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0 = tanpa kuorum"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={pollAnonymous}
                  onChange={(e) => setPollAnonymous(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-900"
                />
                <span>
                  <span className="font-semibold text-slate-900">Voting Rahasia (Anonim)</span>
                  <span className="block text-[11px] text-slate-500">
                    Jika nonaktif, daftar pemilih yang sudah berpartisipasi dapat dilihat pengurus.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={pollAllowChange}
                  onChange={(e) => setPollAllowChange(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-900"
                />
                <span>
                  <span className="font-semibold text-slate-900">Izinkan Ubah Pilihan</span>
                  <span className="block text-[11px] text-slate-500">
                    Anggota dapat mengganti suara selama periode voting masih terbuka.
                  </span>
                </span>
              </label>
            </div>

            {/* Dynamic Option Builder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Opsi Pilihan ({pollOptionDrafts.length})
                </label>
                <button
                  type="button"
                  onClick={() => setPollOptionDrafts((prev) => [...prev, { label: '' }])}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-100"
                >
                  <Plus className="h-3 w-3" />
                  Tambah Opsi
                </button>
              </div>

              <div className="space-y-2">
                {pollOptionDrafts.map((opt, idx) => {
                  const hasVotes = (opt.votes || 0) > 0;
                  const canDelete = pollOptionDrafts.length > 2 && !hasVotes;
                  return (
                    <div key={opt.id || `draft-${idx}`} className="flex items-center gap-2">
                      <span className="w-5 shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        required
                        value={opt.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPollOptionDrafts((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                          );
                        }}
                        placeholder={`Opsi pilihan ke-${idx + 1}`}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-900 focus:outline-hidden"
                      />
                      {hasVotes && (
                        <span
                          title="Opsi ini sudah memiliki suara masuk sehingga tidak dapat dihapus sebelum di-reset"
                          className="shrink-0 rounded bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-600 tabular-nums"
                        >
                          {opt.votes} suara
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() =>
                          setPollOptionDrafts((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title={
                          hasVotes
                            ? 'Tidak dapat menghapus opsi yang sudah memiliki suara'
                            : pollOptionDrafts.length <= 2
                              ? 'Minimal 2 opsi pilihan'
                              : 'Hapus opsi'
                        }
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
              {editingPollId && (
                <p className="text-[11px] text-slate-500">
                  Catatan: Opsi yang sudah memiliki suara masuk tetap dipertahankan agar integritas rekapitulasi terjaga. Gunakan fitur &ldquo;Reset Suara&rdquo; jika ingin mengulang dari nol.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-blue-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60"
            >
              {busy
                ? 'Menyimpan...'
                : editingPollId
                  ? 'Simpan Perubahan Voting'
                  : 'Terbitkan Voting Baru'}
            </button>
          </form>

          {/* Daftar & Monitoring Voting */}
          <div className="lg:col-span-7 space-y-4">
            {/* Search & Filters */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="relative sm:col-span-5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={pollSearch}
                    onChange={(e) => setPollSearch(e.target.value)}
                    placeholder="Cari judul, deskripsi, atau opsi..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-8 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                  {pollSearch && (
                    <button
                      type="button"
                      onClick={() => setPollSearch('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="sm:col-span-4">
                  <select
                    value={pollCatFilter}
                    onChange={(e) => setPollCatFilter(e.target.value as 'Semua' | PollCategory)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Semua">Semua Kategori</option>
                    {POLL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <select
                    value={pollStatusFilter}
                    onChange={(e) =>
                      setPollStatusFilter(e.target.value as 'all' | 'active' | 'closed' | 'expired')
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="all">Semua Status</option>
                    <option value="active">Aktif Berjalan</option>
                    <option value="closed">Ditutup Manual</option>
                    <option value="expired">Kedaluwarsa</option>
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Menampilkan <span className="font-mono font-semibold text-slate-800">{filteredPolls.length}</span> dari{' '}
                <span className="font-mono font-semibold text-slate-800">{data.polls.length}</span> agenda voting
              </p>
            </div>

            {filteredPolls.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <Vote className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  Tidak ada voting yang sesuai filter
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Ubah kata kunci pencarian atau reset filter untuk melihat seluruh polling.
                </p>
              </div>
            ) : (
              filteredPolls.map((p) => {
                const total = p.options.reduce((s, o) => s + o.votes, 0);
                const maxVotes = Math.max(0, ...p.options.map((o) => o.votes));
                const isExpired = Boolean(p.deadline && p.deadline < todayIso);
                const quorumTarget = p.quorumTarget || 0;
                const quorumPct = quorumTarget > 0 ? Math.min(100, Math.round((total / quorumTarget) * 100)) : 0;
                const targetDeptName =
                  !p.targetDepartmentId || p.targetDepartmentId === 'all'
                    ? 'Semua Anggota'
                    : data.departments.find((d) => d.id === p.targetDepartmentId)?.name || p.targetDepartmentId;
                const isVotersExpanded = expandedVoterPollId === p.id;
                const isResetting = confirmResetPollId === p.id;
                const isDeleting = confirmDeletePollId === p.id;

                return (
                  <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    {/* Header metadata */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ${
                            !p.active
                              ? 'bg-slate-100 text-slate-600'
                              : isExpired
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {!p.active ? (
                            <>
                              <Lock className="h-3 w-3" />
                              Ditutup
                            </>
                          ) : isExpired ? (
                            <>
                              <Clock className="h-3 w-3" />
                              Kedaluwarsa
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Aktif
                            </>
                          )}
                        </span>
                        <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-900">
                          {p.category || 'Umum'}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                          <Building2 className="h-3 w-3 text-slate-400" />
                          {targetDeptName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                          <ShieldCheck className="h-3 w-3 text-slate-400" />
                          {p.anonymous !== false ? 'Anonim' : 'Terbuka'}
                        </span>
                        {p.allowChangeVote && (
                          <span className="inline-flex items-center gap-1 rounded bg-teal-50 px-2 py-0.5 font-medium text-teal-800">
                            <RefreshCw className="h-3 w-3" />
                            Bisa Ubah Pilihan
                          </span>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        Batas: {p.deadline}
                      </span>
                    </div>

                    {/* Title & Desc */}
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{p.title}</h3>
                      {p.description && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{p.description}</p>
                      )}
                    </div>

                    {/* Quorum Bar */}
                    {quorumTarget > 0 && (
                      <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-600">Progres Kuorum Partisipasi</span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              total >= quorumTarget ? 'text-emerald-700' : 'text-slate-700'
                            }`}
                          >
                            {total} / {quorumTarget} suara ({quorumPct}%)
                            {total >= quorumTarget ? ' · Kuorum Tercapai' : ''}
                          </span>
                        </div>
                        <svg viewBox="0 0 1000 8" className="h-2 w-full overflow-hidden rounded-full" preserveAspectRatio="none">
                          <rect x="0" y="0" width="1000" height="8" rx="4" className="fill-slate-200" />
                          {quorumPct > 0 && (
                            <rect
                              x="0"
                              y="0"
                              width={Math.max(8, quorumPct * 10)}
                              height="8"
                              rx="4"
                              className={total >= quorumTarget ? 'fill-emerald-600' : 'fill-blue-900'}
                            />
                          )}
                        </svg>
                      </div>
                    )}

                    {/* Options Results with SVG Bars */}
                    <div className="space-y-2.5 text-xs">
                      {p.options.map((o) => {
                        const pct = total > 0 ? Math.round((o.votes / total) * 100) : 0;
                        const isLeader = total > 0 && o.votes === maxVotes;
                        return (
                          <div key={o.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-medium ${
                                  isLeader ? 'text-blue-900 font-semibold' : 'text-slate-700'
                                }`}
                              >
                                {o.label}
                                {isLeader && total > 0 ? ' (Unggul)' : ''}
                              </span>
                              <span className="shrink-0 font-mono font-semibold text-slate-800 tabular-nums">
                                {pct}% · {o.votes} suara
                              </span>
                            </div>
                            <svg viewBox="0 0 1000 8" className="h-2 w-full overflow-hidden rounded-full" preserveAspectRatio="none">
                              <rect x="0" y="0" width="1000" height="8" rx="4" className="fill-slate-100" />
                              {pct > 0 && (
                                <rect
                                  x="0"
                                  y="0"
                                  width={Math.max(8, pct * 10)}
                                  height="8"
                                  rx="4"
                                  className={isLeader ? 'fill-blue-900' : 'fill-slate-400'}
                                />
                              )}
                            </svg>
                          </div>
                        );
                      })}
                    </div>

                    {/* Footer Stats & Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        Total partisipasi: <strong className="text-slate-800">{total}</strong> suara ({p.votedUserIds.length} pemilih)
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.anonymous === false && (
                          <button
                            type="button"
                            onClick={() => setExpandedVoterPollId(isVotersExpanded ? null : p.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Users className="h-3.5 w-3.5" />
                            {isVotersExpanded ? 'Tutup Pemilih' : `Pemilih (${p.votedUserIds.length})`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => exportPollCsv(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => startEditPoll(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () => api.adminTogglePoll(p.id, !p.active).then(() => undefined),
                              `Status voting "${p.title}" diperbarui menjadi ${!p.active ? 'Aktif' : 'Ditutup'}.`,
                              'Gagal mengubah status voting.'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {p.active ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                          {p.active ? 'Tutup' : 'Buka'}
                        </button>
                        <button
                          type="button"
                          disabled={busy || total === 0}
                          onClick={() => {
                            setConfirmDeletePollId(null);
                            setConfirmResetPollId(isResetting ? null : p.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirmResetPollId(null);
                            setConfirmDeletePollId(isDeleting ? null : p.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      </div>
                    </div>

                    {/* Inline 2-step confirmation: Reset votes */}
                    {isResetting && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <span className="flex items-center gap-1.5 font-medium">
                          <AlertTriangle className="h-4 w-4 text-amber-700" />
                          Reset seluruh ({total}) suara pada voting ini menjadi 0?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmResetPollId(null)}
                            className="rounded border border-amber-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setConfirmResetPollId(null);
                              runAction(
                                () => api.adminResetPollVotes(p.id).then(() => undefined),
                                `Seluruh suara pada "${p.title}" telah direset.`,
                                'Gagal mereset suara voting.'
                              );
                            }}
                            className="rounded bg-amber-700 px-2.5 py-1 font-semibold text-white hover:bg-amber-800"
                          >
                            Ya, Reset Suara
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline 2-step confirmation: Delete poll */}
                    {isDeleting && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                        <span className="flex items-center gap-1.5 font-medium">
                          <AlertTriangle className="h-4 w-4 text-red-700" />
                          Hapus permanen voting &ldquo;{p.title}&rdquo;? Tindakan ini tidak dapat dibatalkan.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePollId(null)}
                            className="rounded border border-red-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setConfirmDeletePollId(null);
                              if (editingPollId === p.id) resetPollForm();
                              runAction(
                                () => api.adminDeletePoll(p.id).then(() => undefined),
                                `Voting "${p.title}" berhasil dihapus.`,
                                'Gagal menghapus voting.'
                              );
                            }}
                            className="rounded bg-red-700 px-2.5 py-1 font-semibold text-white hover:bg-red-800"
                          >
                            Ya, Hapus Permanen
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Expanded voter list for non-anonymous polls */}
                    {p.anonymous === false && isVotersExpanded && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Daftar Anggota yang Telah Memberikan Suara ({p.votedUserIds.length})
                        </p>
                        {p.votedUserIds.length === 0 ? (
                          <p className="text-xs text-slate-500">Belum ada anggota yang memberikan suara.</p>
                        ) : (
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {p.votedUserIds.map((uid) => {
                              const voter = visibleMemberById.get(uid);
                              const deptName = voter
                                ? data.departments.find((d) => d.id === voter.departmentId)?.name || '-'
                                : '-';
                              return (
                                <div
                                  key={uid}
                                  className="flex items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                                >
                                  <span className="font-medium text-slate-800">
                                    {voter ? voter.name : 'Anggota Terdaftar'}
                                  </span>
                                  <span className="font-mono text-slate-500">
                                    {voter ? `${voter.memberId} · ${deptName}` : uid}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'kegiatan') {
    const handleCreateEvent = async (e: React.FormEvent) => {
      e.preventDefault();
      await runAction(
        async () => {
          await api.adminCreateEvent({
            title: evTitle,
            category: evCat,
            date: evDate,
            time: evTime,
            location: evLoc,
            quota: evQuota,
            description: evDesc,
          });
          setEvTitle('');
          setEvDesc('');
        },
        'Agenda kegiatan baru berhasil disimpan.',
        'Gagal menyimpan agenda kegiatan.'
      );
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Agenda Kegiatan</h1>
          <p className="text-sm text-slate-500">Publikasikan jadwal rapat, pelatihan, musyawarah, dan kegiatan sosial.</p>
        </div>
        {feedbackBanner}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form onSubmit={handleCreateEvent} className="lg:col-span-5 space-y-3 rounded-xl border border-slate-200 bg-white p-6 self-start">
            <h2 className="text-base font-bold text-slate-900">Tambah Agenda Kegiatan</h2>
            <input
              type="text"
              required
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Nama Kegiatan"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={evCat}
              onChange={(e) => setEvCat(e.target.value as EventCategory)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="Rapat Anggota">Rapat Anggota</option>
              <option value="Rapat Pengurus">Rapat Pengurus</option>
              <option value="Musyawarah">Musyawarah</option>
              <option value="Pendidikan dan Pelatihan">Pendidikan dan Pelatihan</option>
              <option value="Kegiatan Sosial">Kegiatan Sosial</option>
              <option value="Aksi Organisasi">Aksi Organisasi</option>
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="text" value={evTime} onChange={(e) => setEvTime(e.target.value)} placeholder="Jam" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input type="text" value={evLoc} onChange={(e) => setEvLoc(e.target.value)} placeholder="Lokasi" className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="number" min={10} value={evQuota} onChange={(e) => setEvQuota(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
            </div>
            <textarea
              rows={3}
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              placeholder="Deskripsi agenda..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-900 py-2.5 text-sm font-semibold text-white">
              Simpan Agenda
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {data.events.map((ev) => (
              <div key={ev.id} className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <p className="text-xs font-semibold text-blue-900">{ev.category} · <span className="font-mono">{ev.date}</span></p>
                  <h3 className="mt-1 text-sm font-bold text-slate-900">{ev.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {ev.location} · Peserta: {ev.registeredUserIds.length + ev.registeredGuests.length}/{ev.quota}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () => api.adminDeleteEvent(ev.id).then(() => undefined),
                      `Agenda "${ev.title}" berhasil dihapus.`,
                      'Gagal menghapus agenda.'
                    )
                  }
                  className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'dokumen') {
    const handleCreateDoc = async (e: React.FormEvent) => {
      e.preventDefault();
      await runAction(
        async () => {
          await api.adminCreateDocument({
            title: docTitle,
            category: docCat,
            version: docVer,
            summary: docSum,
            contentPreview: docSum,
            memberOnly: docMemberOnly,
          });
          setDocTitle('');
          setDocSum('');
        },
        'Dokumen resmi berhasil ditambahkan.',
        'Gagal menambahkan dokumen.'
      );
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Dokumen Resmi</h1>
          <p className="text-sm text-slate-500">Kelola AD/ART, PKB, peraturan perusahaan, notulen rapat, dan formulir advokasi.</p>
        </div>
        {feedbackBanner}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form onSubmit={handleCreateDoc} className="lg:col-span-4 space-y-3 rounded-xl border border-slate-200 bg-white p-6 self-start">
            <h2 className="text-base font-bold text-slate-900">Tambah Dokumen</h2>
            <input type="text" required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Judul Dokumen" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <select value={docCat} onChange={(e) => setDocCat(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="AD/ART">AD/ART</option>
                <option value="PKB">PKB</option>
                <option value="Peraturan Perusahaan">Peraturan Perusahaan</option>
                <option value="Notulen Rapat">Notulen Rapat</option>
                <option value="Formulir Advokasi">Formulir Advokasi</option>
              </select>
              <input type="text" value={docVer} onChange={(e) => setDocVer(e.target.value)} placeholder="Versi" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <textarea rows={4} required value={docSum} onChange={(e) => setDocSum(e.target.value)} placeholder="Ringkasan & isi pokok dokumen..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={docMemberOnly} onChange={(e) => setDocMemberOnly(e.target.checked)} />
              Khusus Anggota Terdaftar (Portal Anggota)
            </label>
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-900 py-2.5 text-sm font-semibold text-white">
              Simpan Dokumen
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {data.documents.map((doc) => (
              <div key={doc.id} className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <p className="text-xs font-semibold text-blue-900">
                    {doc.category} · {doc.version} · {doc.memberOnly ? 'Khusus Anggota' : 'Publik'}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-slate-900">{doc.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{doc.summary}</p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () => api.adminDeleteDocument(doc.id).then(() => undefined),
                      `Dokumen "${doc.title}" berhasil dihapus.`,
                      'Gagal menghapus dokumen.'
                    )
                  }
                  className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'berita') {

    const resetNewsForm = () => {
      setEditingNewsId(null);
      setNewsTitle('');
      setNewsCat('Berita Organisasi');
      setNewsSum('');
      setNewsContent('');
      setNewsAuthor('');
      setNewsSource('');
      setNewsLocation('');
      setNewsDeptScope('Seluruh Departemen (24 Unit)');
      setNewsPublishedAt(new Date().toISOString().slice(0, 10));
      setNewsTagsInput('');
      setNewsImageUrl('');
      setNewsImageCaption('');
      setNewsGalleryUrls([]);
      setNewsAttachments([]);
      setNewsFeatured(false);
      setNewsStatus('published');
      setDocLinkName('');
      setDocLinkUrl('');
    };

    const handleStartEditNews = (article: NewsArticle) => {
      setErrorMsg('');
      setNoticeMsg('');
      setEditingNewsId(article.id);
      setNewsTitle(article.title);
      setNewsCat(article.category);
      setNewsSum(article.summary);
      setNewsContent(article.content);
      setNewsAuthor(article.author || '');
      setNewsSource(article.sourceName || '');
      setNewsLocation(article.location || '');
      setNewsDeptScope(article.departmentScope || 'Seluruh Departemen (24 Unit)');
      setNewsPublishedAt(article.publishedAt || new Date().toISOString().slice(0, 10));
      setNewsTagsInput((article.tags || []).join(', '));
      setNewsImageUrl(article.imageUrl || '');
      setNewsImageCaption(article.imageCaption || '');
      setNewsGalleryUrls(article.galleryUrls || []);
      setNewsAttachments(article.attachments || []);
      setNewsFeatured(Boolean(article.featured));
      setNewsStatus(article.status === 'draft' ? 'draft' : 'published');
    };

    const handleUploadMainPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Berkas foto utama harus berupa gambar (JPG, PNG, atau WebP).');
        return;
      }
      if (file.size > 3 * 1024 * 1024) {
        setErrorMsg('Ukuran foto utama maksimal 3 MB.');
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        setErrorMsg('');
        setNewsImageUrl(dataUrl);
        if (!newsImageCaption.trim()) {
          setNewsImageCaption(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat foto.');
      }
    };

    const handleUploadGalleryPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;

      const slotsLeft = Math.max(0, 6 - newsGalleryUrls.length);
      if (slotsLeft === 0) {
        setErrorMsg('Maksimal 6 foto dokumentasi tambahan per berita.');
        return;
      }

      const validFiles = files.slice(0, slotsLeft);
      for (const file of validFiles) {
        if (!file.type.startsWith('image/')) {
          setErrorMsg('Semua berkas galeri harus berupa file gambar.');
          return;
        }
        if (file.size > 2.5 * 1024 * 1024) {
          setErrorMsg(`Foto "${file.name}" melebihi batas 2.5 MB.`);
          return;
        }
      }

      try {
        const urls = await Promise.all(validFiles.map(readFileAsDataUrl));
        setErrorMsg('');
        setNewsGalleryUrls((prev) => [...prev, ...urls].slice(0, 6));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca foto galeri.');
      }
    };

    const handleUploadDocuments = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;

      const slotsLeft = Math.max(0, 8 - newsAttachments.length);
      if (slotsLeft === 0) {
        setErrorMsg('Maksimal 8 dokumen lampiran per berita.');
        return;
      }

      const today = new Date().toISOString().slice(0, 10);
      const added: NewsAttachment[] = [];

      for (const file of files.slice(0, slotsLeft)) {
        if (file.size > 4 * 1024 * 1024) {
          setErrorMsg(`Dokumen "${file.name}" melebihi ukuran maksimal 4 MB.`);
          return;
        }
        try {
          const dataUrl = await readFileAsDataUrl(file);
          const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
          added.push({
            id: `natt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            fileType: file.type.includes('pdf')
              ? 'PDF'
              : file.type.startsWith('image/')
                ? `Foto (${ext})`
                : `Dokumen ${ext}`,
            fileSize: formatFileSize(file.size),
            url: dataUrl,
            uploadedAt: today,
          });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : `Gagal memproses "${file.name}".`);
          return;
        }
      }

      setErrorMsg('');
      setNewsAttachments((prev) => [...prev, ...added].slice(0, 8));
    };

    const handleAddDocumentLink = () => {
      const name = docLinkName.trim();
      const url = docLinkUrl.trim();
      if (!name || !url) {
        setErrorMsg('Nama dokumen dan tautan URL wajib diisi untuk menambah tautan lampiran.');
        return;
      }
      if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
        setErrorMsg('URL dokumen harus diawali http://, https://, atau /.');
        return;
      }
      if (newsAttachments.length >= 8) {
        setErrorMsg('Maksimal 8 dokumen lampiran per berita.');
        return;
      }
      setErrorMsg('');
      setNewsAttachments((prev) => [
        ...prev,
        {
          id: `natt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          fileType: 'Tautan Dokumen',
          fileSize: 'Eksternal',
          url,
          uploadedAt: new Date().toISOString().slice(0, 10),
        },
      ]);
      setDocLinkName('');
      setDocLinkUrl('');
    };

    const handleSaveNews = async (e: React.FormEvent) => {
      e.preventDefault();
      const tags = newsTagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        title: newsTitle.trim(),
        category: newsCat,
        summary: newsSum.trim(),
        content: newsContent.trim(),
        author: newsAuthor.trim() || undefined,
        sourceName: newsSource.trim() || undefined,
        location: newsLocation.trim() || undefined,
        departmentScope: newsDeptScope.trim() || undefined,
        publishedAt: newsPublishedAt || undefined,
        tags,
        imageUrl: newsImageUrl.trim() || undefined,
        imageCaption: newsImageCaption.trim() || undefined,
        galleryUrls: newsGalleryUrls,
        attachments: newsAttachments,
        featured: newsFeatured,
        status: newsStatus,
      };

      await runAction(
        async () => {
          if (editingNewsId) {
            await api.adminUpdateNews(editingNewsId, payload);
          } else {
            await api.adminCreateNews(payload);
          }
          resetNewsForm();
        },
        editingNewsId
          ? 'Perubahan artikel berita berhasil disimpan.'
          : newsStatus === 'draft'
            ? 'Draf berita berhasil disimpan.'
            : 'Artikel berita baru berhasil diterbitkan ke Website Publik.',
        editingNewsId ? 'Gagal memperbarui berita.' : 'Gagal menerbitkan berita.'
      );
    };

    const totalNewsCount = data.news.length;
    const publishedCount = data.news.filter((n) => n.status !== 'draft').length;
    const draftCount = data.news.filter((n) => n.status === 'draft').length;
    const featuredCount = data.news.filter((n) => n.featured).length;
    const totalAttachmentsCount = data.news.reduce((s, n) => s + (n.attachments?.length || 0), 0);

    const filteredAdminNews = data.news.filter((item) => {
      const matchesCat = newsFilterCat === 'Semua' || item.category === newsFilterCat;
      const matchesStatus =
        newsFilterStatus === 'all' ||
        (newsFilterStatus === 'draft' ? item.status === 'draft' : item.status !== 'draft');
      const q = newsSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        (item.author || '').toLowerCase().includes(q) ||
        (item.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchesCat && matchesStatus && matchesSearch;
    });

    const estReadMin = Math.max(2, Math.ceil(newsContent.trim().length / 600));

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Manajemen Berita, Foto &amp; Dokumen</h1>
            <p className="text-sm text-slate-500">
              Kelola artikel organisasi, lampiran foto dokumentasi, berkas PDF/dokumen pendukung, dan metadata publikasi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start">
            {onSwitchMode && (
              <button
                type="button"
                onClick={() => onSwitchMode('media')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Images className="h-3.5 w-3.5 text-blue-900" />
                Kelola Galeri Media
              </button>
            )}
            {editingNewsId && (
              <button
                type="button"
                onClick={resetNewsForm}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <X className="h-3.5 w-3.5" />
                Batal Edit &amp; Buat Baru
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-5">
          <div className="p-4">
            <p className="text-[11px] text-slate-500">Total Artikel</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">{totalNewsCount}</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500">Tayang Publik</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">{publishedCount}</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500">Draf Tersimpan</p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">{draftCount}</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500">Berita Sorotan</p>
            <p className="mt-1 font-mono text-xl font-bold text-blue-900 tabular-nums">{featuredCount}</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-500">Dokumen Terlampir</p>
            <p className="mt-1 font-mono text-xl font-bold text-teal-700 tabular-nums">{totalAttachmentsCount}</p>
          </div>
        </div>

        {feedbackBanner}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Form Create / Edit Detailed News */}
          <form
            onSubmit={handleSaveNews}
            className="lg:col-span-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingNewsId ? 'Edit Artikel & Lampiran' : 'Terbitkan Artikel Berita Baru'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Lengkapi informasi redaksi, foto utama, galeri, serta dokumen pendukung.
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-400">~{estReadMin} mnt baca</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Berita *</label>
                <input
                  type="text"
                  required
                  value={newsTitle}
                  onChange={(e) => setNewsTitle(e.target.value)}
                  placeholder="Contoh: Hasil Perundingan Bipartit Kenaikan Tunjangan Shift"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori</label>
                  <select
                    value={newsCat}
                    onChange={(e) => setNewsCat(e.target.value as NewsCategory)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Berita Organisasi">Berita Organisasi</option>
                    <option value="Informasi Ketenagakerjaan">Informasi Ketenagakerjaan</option>
                    <option value="Peraturan Perusahaan">Peraturan Perusahaan</option>
                    <option value="Informasi Perundingan">Informasi Perundingan</option>
                    <option value="Hasil Rapat">Hasil Rapat</option>
                    <option value="Informasi Kebijakan Perusahaan">Informasi Kebijakan Perusahaan</option>
                    <option value="Artikel Edukasi Pekerja">Artikel Edukasi Pekerja</option>
                    <option value="Dokumentasi Kegiatan">Dokumentasi Kegiatan</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Tayang</label>
                  <input
                    type="date"
                    value={newsPublishedAt}
                    onChange={(e) => setNewsPublishedAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Penulis / Bidang Penerbit</label>
                  <input
                    type="text"
                    value={newsAuthor}
                    onChange={(e) => setNewsAuthor(e.target.value)}
                    placeholder="Tim Humas & Advokasi SPM"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Narasumber / Sumber Resmi</label>
                  <input
                    type="text"
                    value={newsSource}
                    onChange={(e) => setNewsSource(e.target.value)}
                    placeholder="Forum LKS Bipartit / Komite P2K3"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Lokasi Kegiatan / Terkait</label>
                  <input
                    type="text"
                    value={newsLocation}
                    onChange={(e) => setNewsLocation(e.target.value)}
                    placeholder="Aula Utama Pabrik / Sekretariat"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Unit / Departemen Terkait</label>
                  <select
                    value={newsDeptScope}
                    onChange={(e) => setNewsDeptScope(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Seluruh Departemen (24 Unit)">Seluruh Departemen (24 Unit)</option>
                    <option value="Koordinator 24 Departemen">Koordinator 24 Departemen</option>
                    <option value="Operasional & Produksi">Operasional &amp; Produksi</option>
                    <option value="Kualitas & Riset (QC/QA/R&D)">Kualitas &amp; Riset (QC/QA/R&amp;D)</option>
                    {data.departments.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tag / Kata Kunci <span className="font-normal text-slate-400">(pisahkan dengan koma)</span>
                </label>
                <input
                  type="text"
                  value={newsTagsInput}
                  onChange={(e) => setNewsTagsInput(e.target.value)}
                  placeholder="PKB, K3 Farmasi, Tunjangan Shift, Bipartit"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Ringkasan Singkat (Lead)</label>
                <input
                  type="text"
                  value={newsSum}
                  onChange={(e) => setNewsSum(e.target.value)}
                  placeholder="Intisari berita yang tampil pada kartu ringkasan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Isi Lengkap Artikel *</label>
                <textarea
                  rows={5}
                  required
                  value={newsContent}
                  onChange={(e) => setNewsContent(e.target.value)}
                  placeholder="Tulis isi lengkap berita, poin kesepakatan, atau kronologi kegiatan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Foto Utama & Galeri Dokumentasi */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <ImagePlus className="h-4 w-4 text-blue-900" />
                  Foto Utama &amp; Dokumentasi
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-900/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-50">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Unggah Foto Utama
                  <input type="file" accept="image/*" onChange={handleUploadMainPhoto} className="hidden" />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={newsImageUrl.startsWith('data:') ? '' : newsImageUrl}
                  onChange={(e) => setNewsImageUrl(e.target.value)}
                  placeholder="Atau tempel URL foto (/assets/...)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                />
                <input
                  type="text"
                  value={newsImageCaption}
                  onChange={(e) => setNewsImageCaption(e.target.value)}
                  placeholder="Keterangan / caption foto..."
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              {newsImageUrl && (
                <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <img
                    src={newsImageUrl}
                    alt={newsImageCaption || 'Pratinjau foto berita'}
                    className="h-40 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setNewsImageUrl('');
                      setNewsImageCaption('');
                    }}
                    className="absolute right-2 top-2 rounded-md bg-slate-900/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-600"
                  >
                    Hapus Foto
                  </button>
                </div>
              )}

              <div className="border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Galeri Foto Tambahan ({newsGalleryUrls.length}/6)
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                    <ImagePlus className="h-3 w-3" />
                    Tambah Foto Galeri
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleUploadGalleryPhotos}
                      className="hidden"
                    />
                  </label>
                </div>

                {newsGalleryUrls.length > 0 && (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {newsGalleryUrls.map((url, idx) => (
                      <div key={idx} className="group relative overflow-hidden rounded-md border border-slate-200 bg-white">
                        <img src={url} alt={`Galeri ${idx + 1}`} className="h-16 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setNewsGalleryUrls((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Hapus foto galeri"
                          className="absolute right-1 top-1 rounded bg-slate-900/80 p-0.5 text-white hover:bg-red-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Lampiran Dokumen Resmi */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Paperclip className="h-4 w-4 text-teal-700" />
                  Dokumen Lampiran ({newsAttachments.length}/8)
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-700/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-50">
                  <FileText className="h-3.5 w-3.5" />
                  Unggah Berkas (PDF/Doc/Foto)
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,image/*"
                    multiple
                    onChange={handleUploadDocuments}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                <input
                  type="text"
                  value={docLinkName}
                  onChange={(e) => setDocLinkName(e.target.value)}
                  placeholder="Nama dokumen / risalah..."
                  className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                />
                <input
                  type="text"
                  value={docLinkUrl}
                  onChange={(e) => setDocLinkUrl(e.target.value)}
                  placeholder="URL tautan dokumen (https://...)"
                  className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleAddDocumentLink}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Tautkan
                </button>
              </div>

              {newsAttachments.length > 0 && (
                <div className="space-y-1.5">
                  {newsAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-teal-700" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">{att.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {att.fileType} · {att.fileSize}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={safeHrefUrl(att.url)}
                          download={att.name}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                          title="Unduh / Pratinjau"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setNewsAttachments((prev) => prev.filter((item) => item.id !== att.id))}
                          className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                          title="Hapus lampiran"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Opsi Publikasi & Submit */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newsFeatured}
                  onChange={(e) => setNewsFeatured(e.target.checked)}
                />
                <Star className={`h-3.5 w-3.5 ${newsFeatured ? 'text-amber-500 fill-amber-400' : 'text-slate-400'}`} />
                Tandai sebagai Sorotan Utama
              </label>
              <select
                value={newsStatus}
                onChange={(e) => setNewsStatus(e.target.value as 'published' | 'draft')}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
              >
                <option value="published">Status: Tayang Publik</option>
                <option value="draft">Status: Simpan sebagai Draf</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-lg bg-blue-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60"
              >
                {busy
                  ? 'Menyimpan...'
                  : editingNewsId
                    ? 'Simpan Perubahan Berita'
                    : newsStatus === 'draft'
                      ? 'Simpan Draf Berita'
                      : 'Publikasikan Berita'}
              </button>
              {editingNewsId && (
                <button
                  type="button"
                  onClick={resetNewsForm}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
              )}
            </div>
          </form>

          {/* Daftar Artikel Berita & Filter */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={newsSearch}
                  onChange={(e) => setNewsSearch(e.target.value)}
                  placeholder="Cari judul, tag, atau penulis..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <select
                value={newsFilterCat}
                onChange={(e) => setNewsFilterCat(e.target.value as 'Semua' | NewsCategory)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="Semua">Semua Kategori</option>
                <option value="Berita Organisasi">Berita Organisasi</option>
                <option value="Informasi Ketenagakerjaan">Informasi Ketenagakerjaan</option>
                <option value="Peraturan Perusahaan">Peraturan Perusahaan</option>
                <option value="Informasi Perundingan">Informasi Perundingan</option>
                <option value="Hasil Rapat">Hasil Rapat</option>
                <option value="Informasi Kebijakan Perusahaan">Informasi Kebijakan Perusahaan</option>
                <option value="Artikel Edukasi Pekerja">Artikel Edukasi Pekerja</option>
                <option value="Dokumentasi Kegiatan">Dokumentasi Kegiatan</option>
              </select>
              <select
                value={newsFilterStatus}
                onChange={(e) => setNewsFilterStatus(e.target.value as 'all' | 'published' | 'draft')}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="all">Semua Status</option>
                <option value="published">Tayang</option>
                <option value="draft">Draf</option>
              </select>
            </div>

            <div className="space-y-3">
              {filteredAdminNews.map((n) => {
                const isDraft = n.status === 'draft';
                const attCount = n.attachments?.length || 0;
                const photoCount = (n.imageUrl ? 1 : 0) + (n.galleryUrls?.length || 0);
                return (
                  <div
                    key={n.id}
                    className={`rounded-xl border bg-white p-5 transition-colors ${
                      editingNewsId === n.id ? 'border-blue-900 ring-1 ring-blue-900/20' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex gap-3.5 min-w-0 flex-1">
                        {n.imageUrl && (
                          <img
                            src={n.imageUrl}
                            alt={n.title}
                            className="hidden h-20 w-24 shrink-0 rounded-lg border border-slate-200 object-cover sm:block"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-semibold text-blue-900">{n.category}</span>
                            <span className="font-mono text-slate-400">· {n.publishedAt}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold ${
                                isDraft ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {isDraft ? 'Draf' : 'Tayang'}
                            </span>
                            {n.featured && (
                              <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-900">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                                Sorotan
                              </span>
                            )}
                          </div>
                          <h3 className="mt-1 text-sm font-bold text-slate-900">{n.title}</h3>
                          <p className="mt-1 text-xs text-slate-600 line-clamp-2">{n.summary}</p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>Oleh: {n.author}</span>
                            {n.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-slate-400" />
                                {n.location}
                              </span>
                            )}
                            {n.departmentScope && (
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="h-3 w-3 text-slate-400" />
                                {n.departmentScope}
                              </span>
                            )}
                            {photoCount > 0 && (
                              <span className="font-medium text-blue-900">{photoCount} Foto</span>
                            )}
                            {attCount > 0 && (
                              <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                                <Paperclip className="h-3 w-3" />
                                {attCount} Dokumen
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStartEditNews(n)}
                          title="Edit artikel & lampiran"
                          className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () =>
                                api
                                  .adminUpdateNews(n.id, { status: isDraft ? 'published' : 'draft' })
                                  .then(() => undefined),
                              `Status berita "${n.title}" diubah menjadi ${isDraft ? 'Tayang' : 'Draf'}.`,
                              'Gagal mengubah status berita.'
                            )
                          }
                          title={isDraft ? 'Tayangkan berita' : 'Simpan sebagai draf'}
                          className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {isDraft ? <Eye className="h-3.5 w-3.5 text-emerald-700" /> : <EyeOff className="h-3.5 w-3.5 text-amber-700" />}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () => api.adminDeleteNews(n.id).then(() => undefined),
                              `Berita "${n.title}" berhasil dihapus.`,
                              'Gagal menghapus berita.'
                            )
                          }
                          title="Hapus berita"
                          className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {filteredAdminNews.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
                  Tidak ada artikel berita yang sesuai dengan filter pencarian.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'media') {
    const rawAssets = data.mediaAssets || [];

    const getAssetUsages = (url: string): string[] => {
      const refs: string[] = [];
      for (const n of data.news) {
        if (
          n.imageUrl === url ||
          (n.galleryUrls || []).includes(url) ||
          (n.attachments || []).some((att) => att.url === url)
        ) {
          refs.push(`Berita: ${n.title}`);
        }
      }
      for (const o of data.officers) {
        if (o.photoUrl === url) {
          refs.push(`Pengurus: ${o.name}`);
        }
      }
      for (const u of data.users) {
        if (u.avatarUrl === url) {
          refs.push(`Profil Anggota: ${u.name}`);
        }
      }
      return refs;
    };

    const parseSizeBytes = (asset: MediaAsset): number => {
      if (typeof asset.sizeBytes === 'number' && Number.isFinite(asset.sizeBytes)) return asset.sizeBytes;
      const match = /^([\d.]+)\s*(B|KB|MB)$/i.exec(asset.fileSize || '');
      if (!match) return 0;
      const num = Number(match[1]);
      const unit = match[2].toUpperCase();
      if (unit === 'MB') return Math.round(num * 1024 * 1024);
      if (unit === 'KB') return Math.round(num * 1024);
      return Math.round(num);
    };

    const enrichedAssets = rawAssets.map((asset) => {
      const usages = getAssetUsages(asset.url);
      return {
        asset,
        usages,
        isUnused: usages.length === 0,
        computedBytes: parseSizeBytes(asset),
      };
    });

    const totalAssetsCount = enrichedAssets.length;
    const photoAssetsCount = enrichedAssets.filter((item) => item.asset.kind === 'photo').length;
    const docAssetsCount = enrichedAssets.filter((item) => item.asset.kind === 'document').length;
    const usedAssetsCount = enrichedAssets.filter((item) => !item.isUnused).length;
    const unusedAssets = enrichedAssets.filter((item) => item.isUnused);
    const unusedAssetsCount = unusedAssets.length;

    const query = mediaSearch.trim().toLowerCase();
    const filteredAssets = enrichedAssets
      .filter((item) => {
        if (mediaTypeFilter !== 'all' && item.asset.kind !== mediaTypeFilter) return false;
        if (mediaUsageFilter === 'used' && item.isUnused) return false;
        if (mediaUsageFilter === 'unused' && !item.isUnused) return false;
        if (!query) return true;
        return (
          item.asset.name.toLowerCase().includes(query) ||
          (item.asset.caption || '').toLowerCase().includes(query) ||
          item.asset.fileType.toLowerCase().includes(query) ||
          item.asset.uploadedBy.toLowerCase().includes(query) ||
          item.usages.some((u) => u.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => {
        if (mediaSort === 'oldest') return a.asset.uploadedAt.localeCompare(b.asset.uploadedAt);
        if (mediaSort === 'name') return a.asset.name.localeCompare(b.asset.name, 'id');
        if (mediaSort === 'size') return b.computedBytes - a.computedBytes;
        return b.asset.uploadedAt.localeCompare(a.asset.uploadedAt);
      });

    const filteredUnusedIds = filteredAssets.filter((item) => item.isUnused).map((item) => item.asset.id);
    const selectedUnusedSet = new Set(
      selectedMediaIds.filter((id) => unusedAssets.some((u) => u.asset.id === id))
    );
    const selectedUnusedCount = selectedUnusedSet.size;
    const allFilteredUnusedSelected =
      filteredUnusedIds.length > 0 && filteredUnusedIds.every((id) => selectedUnusedSet.has(id));

    const handleToggleSelectAsset = (id: string) => {
      setConfirmBulkMode('none');
      setSelectedMediaIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const handleToggleSelectAllUnused = () => {
      setConfirmBulkMode('none');
      if (allFilteredUnusedSelected) {
        setSelectedMediaIds((prev) => prev.filter((id) => !filteredUnusedIds.includes(id)));
      } else {
        setSelectedMediaIds((prev) => Array.from(new Set([...prev, ...filteredUnusedIds])));
      }
    };

    const handleUploadMediaFiles = async (e: React.ChangeEvent<HTMLInputElement>, expectedKind: 'photo' | 'document') => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;

      const items: Array<{
        name: string;
        kind: 'photo' | 'document';
        fileType: string;
        fileSize: string;
        sizeBytes?: number;
        url: string;
        caption?: string;
      }> = [];

      for (const file of files.slice(0, 12)) {
        if (expectedKind === 'photo' && !file.type.startsWith('image/')) {
          setErrorMsg(`Berkas "${file.name}" bukan file gambar yang valid.`);
          return;
        }
        const limitBytes = expectedKind === 'photo' ? 3 * 1024 * 1024 : 4 * 1024 * 1024;
        if (file.size > limitBytes) {
          setErrorMsg(
            `Berkas "${file.name}" melebihi batas ukuran ${expectedKind === 'photo' ? '3 MB' : '4 MB'}.`
          );
          return;
        }
        try {
          const dataUrl = await readFileAsDataUrl(file);
          const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
          const isImg = file.type.startsWith('image/');
          items.push({
            name: file.name,
            kind: isImg ? 'photo' : 'document',
            fileType: isImg
              ? `Foto ${ext}`
              : file.type.includes('pdf')
                ? 'Dokumen PDF'
                : `Dokumen ${ext}`,
            fileSize: formatFileSize(file.size),
            sizeBytes: file.size,
            url: dataUrl,
          });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : `Gagal memproses "${file.name}".`);
          return;
        }
      }

      await runAction(
        async () => {
          const res = await api.adminUploadMedia(items);
          if (res.added.length === 0) {
            throw new Error('Tidak ada berkas baru yang ditambahkan.');
          }
        },
        `${items.length} ${expectedKind === 'photo' ? 'foto' : 'dokumen'} berhasil diunggah ke Galeri Media.`,
        'Gagal mengunggah berkas ke Galeri Media.'
      );
    };

    const handleRegisterMediaUrl = async (e: React.FormEvent) => {
      e.preventDefault();
      const name = mediaUrlName.trim();
      const url = mediaUrlValue.trim();
      if (!name || !url) {
        setErrorMsg('Nama berkas dan URL aset wajib diisi.');
        return;
      }
      if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) {
        setErrorMsg('URL aset harus diawali http://, https://, atau /.');
        return;
      }

      await runAction(
        async () => {
          await api.adminUploadMedia([
            {
              name,
              kind: mediaUrlKind,
              fileType: mediaUrlKind === 'photo' ? 'Tautan Foto' : 'Tautan Dokumen',
              fileSize: 'Eksternal',
              url,
              caption: mediaUrlCaption.trim() || undefined,
            },
          ]);
          setMediaUrlName('');
          setMediaUrlValue('');
          setMediaUrlCaption('');
          setShowUrlUploadForm(false);
        },
        'Tautan aset media berhasil ditambahkan ke Galeri Media.',
        'Gagal menambahkan tautan media.'
      );
    };

    const handleConfirmBulkDelete = async () => {
      const targetIds = confirmBulkMode === 'selected' ? Array.from(selectedUnusedSet) : undefined;
      const unusedOnly = confirmBulkMode === 'all-unused';
      if (confirmBulkMode === 'selected' && (!targetIds || targetIds.length === 0)) {
        setConfirmBulkMode('none');
        return;
      }

      await runAction(
        async () => {
          const res = await api.adminBulkDeleteMedia({ ids: targetIds, unusedOnly });
          setSelectedMediaIds([]);
          setConfirmBulkMode('none');
          if (res.deletedCount === 0) {
            throw new Error('Tidak ada aset tidak terpakai yang dihapus.');
          }
        },
        `Pembersihan massal selesai: aset tidak terpakai berhasil dihapus.`,
        'Gagal menghapus massal aset media.'
      );
    };

    const handleSingleDeleteAsset = async (asset: MediaAsset) => {
      await runAction(
        async () => {
          await api.adminDeleteMedia(asset.id);
          setSelectedMediaIds((prev) => prev.filter((id) => id !== asset.id));
          setConfirmDeleteSingleId(null);
          if (previewMediaAsset?.id === asset.id) {
            setPreviewMediaAsset(null);
          }
        },
        `Aset "${asset.name}" berhasil dihapus dari Galeri Media.`,
        'Gagal menghapus aset media.'
      );
    };

    const handleCopyUrl = async (asset: MediaAsset) => {
      try {
        await navigator.clipboard.writeText(asset.url);
        setCopiedMediaId(asset.id);
        setTimeout(() => {
          setCopiedMediaId((prev) => (prev === asset.id ? null : prev));
        }, 1800);
      } catch {
        setErrorMsg('Gagal menyalin URL ke papan klip.');
      }
    };

    const handleUseAssetInNews = (asset: MediaAsset) => {
      if (asset.kind === 'photo') {
        if (!newsImageUrl) {
          setNewsImageUrl(asset.url);
          if (asset.caption && !newsImageCaption) {
            setNewsImageCaption(asset.caption);
          }
        } else if (newsGalleryUrls.length < 6 && !newsGalleryUrls.includes(asset.url) && newsImageUrl !== asset.url) {
          setNewsGalleryUrls((prev) => [...prev, asset.url]);
        }
      } else {
        if (newsAttachments.length < 8 && !newsAttachments.some((a) => a.url === asset.url)) {
          setNewsAttachments((prev) => [
            ...prev,
            {
              id: `natt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              name: asset.name,
              fileType: asset.fileType,
              fileSize: asset.fileSize,
              url: asset.url,
              uploadedAt: asset.uploadedAt,
            },
          ]);
        }
      }
      onSwitchMode?.('berita');
    };

    const decodeTextPreview = (url: string): string | null => {
      if (url.startsWith('data:text/plain;charset=utf-8,')) {
        try {
          return decodeURIComponent(url.slice('data:text/plain;charset=utf-8,'.length));
        } catch {
          return null;
        }
      }
      return null;
    };

    return (
      <div className="space-y-6">
        {/* Header & Upload Actions */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Galeri Media &amp; Aset Dokumen</h1>
            <p className="text-sm text-slate-500">
              Kelola seluruh foto dokumentasi dan lampiran dokumen, pantau referensi konten aktif, serta bersihkan aset tidak terpakai.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap shrink-0">
              <ImagePlus className="h-3.5 w-3.5" />
              Unggah Foto
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => handleUploadMediaFiles(e, 'photo')}
                className="hidden"
              />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0">
              <Upload className="h-3.5 w-3.5 text-teal-700" />
              Unggah Dokumen
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                multiple
                onChange={(e) => handleUploadMediaFiles(e, 'document')}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowUrlUploadForm((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                showUrlUploadForm
                  ? 'border-blue-900 bg-blue-50 text-blue-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              Tambah Tautan
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-5">
          <div className="p-4">
            <p className="text-xs text-slate-500">Total Aset Media</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">{totalAssetsCount}</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Total Foto</p>
            <p className="mt-1 font-mono text-xl font-bold text-blue-900 tabular-nums">{photoAssetsCount}</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Total Dokumen</p>
            <p className="mt-1 font-mono text-xl font-bold text-teal-700 tabular-nums">{docAssetsCount}</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Sedang Digunakan</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">{usedAssetsCount}</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-500">Tidak Terpakai</p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">{unusedAssetsCount}</p>
          </div>
        </div>

        {feedbackBanner}

        {/* Optional Register External URL Drawer */}
        {showUrlUploadForm && (
          <form
            onSubmit={handleRegisterMediaUrl}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Daftarkan Aset Foto atau Dokumen via URL</h2>
              <button
                type="button"
                onClick={() => setShowUrlUploadForm(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup form URL"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                required
                value={mediaUrlName}
                onChange={(e) => setMediaUrlName(e.target.value)}
                placeholder="Nama berkas / judul aset..."
                className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
              <select
                value={mediaUrlKind}
                onChange={(e) => setMediaUrlKind(e.target.value as 'photo' | 'document')}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              >
                <option value="photo">Foto / Gambar</option>
                <option value="document">Dokumen / PDF</option>
              </select>
              <input
                type="text"
                required
                value={mediaUrlValue}
                onChange={(e) => setMediaUrlValue(e.target.value)}
                placeholder="URL (https://... atau /assets/...)"
                className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
              <input
                type="text"
                value={mediaUrlCaption}
                onChange={(e) => setMediaUrlCaption(e.target.value)}
                placeholder="Keterangan singkat (opsional)"
                className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                {busy ? 'Menyimpan...' : 'Simpan ke Galeri Media'}
              </button>
            </div>
          </form>
        )}

        {/* Search, Filter & Bulk Unused Cleanup Controls */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={mediaSearch}
                onChange={(e) => setMediaSearch(e.target.value)}
                placeholder="Cari nama berkas, keterangan, pengunggah, atau berita terkait..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Type Segmented Control */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'photo', label: 'Foto' },
                    { id: 'document', label: 'Dokumen' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMediaTypeFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      mediaTypeFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Usage Status Segmented Control */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: 'Semua Status' },
                    { id: 'used', label: 'Terpakai' },
                    { id: 'unused', label: 'Tidak Terpakai' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMediaUsageFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      mediaUsageFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                value={mediaSort}
                onChange={(e) => setMediaSort(e.target.value as 'newest' | 'oldest' | 'name' | 'size')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
                aria-label="Urutkan aset media"
              >
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
                <option value="name">Nama A–Z</option>
                <option value="size">Ukuran Terbesar</option>
              </select>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMediaLayout('grid')}
                  title="Tampilan Grid"
                  aria-label="Tampilan Grid"
                  className={`rounded-md p-1.5 transition-colors ${
                    mediaLayout === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMediaLayout('list')}
                  title="Tampilan Daftar"
                  aria-label="Tampilan Daftar"
                  className={`rounded-md p-1.5 transition-colors ${
                    mediaLayout === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Bulk Action Bar for Unused Assets */}
          <div className="flex flex-col justify-between gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <button
                type="button"
                disabled={filteredUnusedIds.length === 0 || busy}
                onClick={handleToggleSelectAllUnused}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                {allFilteredUnusedSelected
                  ? `Batalkan Pilihan (${filteredUnusedIds.length})`
                  : `Pilih Semua Tidak Terpakai (${filteredUnusedIds.length})`}
              </button>
              <span className="font-mono text-slate-500 tabular-nums">
                {selectedUnusedCount > 0
                  ? `${selectedUnusedCount} aset tidak terpakai dipilih`
                  : `${filteredAssets.length} dari ${totalAssetsCount} aset ditampilkan`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedUnusedCount > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmBulkMode('selected')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Terpilih ({selectedUnusedCount})
                </button>
              )}
              {unusedAssetsCount > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmBulkMode('all-unused')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Semua Tidak Terpakai ({unusedAssetsCount})
                </button>
              )}
            </div>
          </div>

          {/* Inline Bulk Deletion Confirmation */}
          {confirmBulkMode !== 'none' && (
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5 sm:items-center">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5 sm:mt-0" />
                <span>
                  {confirmBulkMode === 'selected'
                    ? `Anda akan menghapus permanen ${selectedUnusedCount} aset yang dipilih. Aset yang sedang digunakan pada berita atau profil tetap aman dan tidak tersentuh.`
                    : `Anda akan membersihkan seluruh ${unusedAssetsCount} aset yang tidak terpakai dari Galeri Media. Seluruh aset yang sedang digunakan pada konten aktif tetap dilindungi.`}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmBulkMode('none')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmBulkDelete}
                  className="rounded-lg bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {busy ? 'Menghapus...' : 'Ya, Hapus Permanen'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Media Assets View: Grid or List */}
        {filteredAssets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Images className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-sm font-bold text-slate-900">Belum Ada Aset Media yang Cocok</h3>
            <p className="mt-1 text-xs text-slate-500">
              {totalAssetsCount === 0
                ? 'Unggah foto dokumentasi atau berkas dokumen pertama Anda untuk mulai mengelola pustaka media.'
                : 'Coba ubah kata kunci pencarian atau filter kategori/status pemakaian.'}
            </p>
            {totalAssetsCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMediaSearch('');
                  setMediaTypeFilter('all');
                  setMediaUsageFilter('all');
                }}
                className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset Filter Pencarian
              </button>
            )}
          </div>
        ) : mediaLayout === 'grid' ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAssets.map(({ asset, usages, isUnused }) => {
              const isSelected = selectedUnusedSet.has(asset.id);
              const isExternal = /^https?:\/\//i.test(asset.url);
              const imgFailed = Boolean(brokenImageIds[asset.id]);

              return (
                <div
                  key={asset.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-white transition-colors ${
                    isSelected ? 'border-blue-900 ring-1 ring-blue-900/20' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    {/* Visual Thumbnail / Document Header */}
                    <div className="relative aspect-16/10 w-full overflow-hidden border-b border-slate-100 bg-slate-50">
                      {asset.kind === 'photo' && !imgFailed ? (
                        <img
                          src={asset.url}
                          alt={asset.caption || asset.name}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenImageIds((prev) => ({ ...prev, [asset.id]: true }))}
                          onClick={() => setPreviewMediaAsset(asset)}
                          className="h-full w-full cursor-pointer object-cover transition-transform duration-200 hover:scale-[1.02]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPreviewMediaAsset(asset)}
                          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-50 p-4 text-center hover:bg-slate-100/80 transition-colors"
                        >
                          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-teal-700">
                            {asset.kind === 'photo' ? <Images className="h-5 w-5 text-slate-400" /> : <FileText className="h-5 w-5" />}
                          </div>
                          <span className="max-w-[200px] truncate font-mono text-[11px] font-semibold text-slate-600">
                            {asset.fileType}
                          </span>
                        </button>
                      )}

                      {/* Top Selection Checkbox (Enabled for Unused Assets) */}
                      <div className="absolute left-2.5 top-2.5">
                        {isUnused ? (
                          <label
                            title="Pilih aset tidak terpakai untuk dihapus massal"
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white/95 shadow-xs hover:border-blue-900"
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectAsset(asset.id)}
                              className="h-3.5 w-3.5 accent-blue-900 cursor-pointer"
                            />
                          </label>
                        ) : (
                          <span
                            title="Aset sedang digunakan pada konten aktif"
                            className="inline-flex items-center rounded-md border border-slate-200 bg-white/95 px-2 py-1 text-[11px] font-semibold text-emerald-700 shadow-xs"
                          >
                            Aktif
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Metadata & Usage Info */}
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums truncate">
                          {asset.fileType} · {asset.fileSize} · {asset.uploadedAt}
                        </span>
                      </div>

                      <h3 className="truncate text-sm font-bold text-slate-900" title={asset.name}>
                        {asset.name}
                      </h3>

                      {asset.caption && (
                        <p className="text-xs text-slate-600 line-clamp-2">{asset.caption}</p>
                      )}

                      <div className="pt-1 text-xs">
                        {isUnused ? (
                          <p className="font-semibold text-amber-700">Tidak terpakai · Siap dibersihkan</p>
                        ) : (
                          <p className="truncate font-medium text-emerald-700" title={usages.join('\n')}>
                            Dipakai ({usages.length}): {usages[0]}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] text-slate-400 truncate">Oleh {asset.uploadedBy}</p>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="border-t border-slate-100 px-4 py-2.5 bg-slate-50/50">
                    {confirmDeleteSingleId === asset.id ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-red-700">Hapus aset ini?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteSingleId(null)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSingleDeleteAsset(asset)}
                            className="rounded bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewMediaAsset(asset)}
                            title="Pratinjau aset"
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={safeHrefUrl(asset.url)}
                            download={isExternal ? undefined : asset.name}
                            target={isExternal ? '_blank' : undefined}
                            rel={isExternal ? 'noopener noreferrer' : undefined}
                            title={isExternal ? 'Buka tautan dokumen' : 'Unduh berkas'}
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            {isExternal ? <ExternalLink className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(asset)}
                            title="Salin URL / Data URI aset"
                            className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            {copiedMediaId === asset.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {onSwitchMode && (
                            <button
                              type="button"
                              onClick={() => handleUseAssetInNews(asset)}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-50 whitespace-nowrap"
                            >
                              Pakai di Berita
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!isUnused || busy}
                          onClick={() => setConfirmDeleteSingleId(asset.id)}
                          title={
                            isUnused
                              ? 'Hapus aset tidak terpakai'
                              : 'Tidak dapat dihapus karena sedang digunakan pada konten aktif'
                          }
                          className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300 disabled:hover:bg-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="w-10 px-4 py-3">Pilih</th>
                  <th className="px-4 py-3">Nama Berkas</th>
                  <th className="px-4 py-3">Jenis &amp; Ukuran</th>
                  <th className="px-4 py-3">Status Pemakaian</th>
                  <th className="px-4 py-3">Tanggal Unggah</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssets.map(({ asset, usages, isUnused }) => {
                  const isSelected = selectedUnusedSet.has(asset.id);
                  const isExternal = /^https?:\/\//i.test(asset.url);
                  const imgFailed = Boolean(brokenImageIds[asset.id]);

                  return (
                    <tr key={asset.id} className={isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50/80'}>
                      <td className="px-4 py-3">
                        {isUnused ? (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectAsset(asset.id)}
                            aria-label={`Pilih ${asset.name}`}
                            className="h-3.5 w-3.5 accent-blue-900 cursor-pointer"
                          />
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700">Aktif</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          {asset.kind === 'photo' && !imgFailed ? (
                            <img
                              src={asset.url}
                              alt={asset.name}
                              referrerPolicy="no-referrer"
                              onError={() => setBrokenImageIds((prev) => ({ ...prev, [asset.id]: true }))}
                              className="h-9 w-12 shrink-0 rounded border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-teal-700">
                              <FileText className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 max-w-[240px]">{asset.name}</p>
                            <p className="truncate text-[11px] text-slate-500 max-w-[240px]">
                              {asset.caption || `Oleh ${asset.uploadedBy}`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {asset.fileType} · {asset.fileSize}
                      </td>
                      <td className="px-4 py-3 max-w-[240px]">
                        {isUnused ? (
                          <span className="font-semibold text-amber-700">Tidak Terpakai</span>
                        ) : (
                          <span className="block truncate font-medium text-emerald-700" title={usages.join('\n')}>
                            Dipakai ({usages.length}): {usages[0]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {asset.uploadedAt}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewMediaAsset(asset)}
                            title="Pratinjau"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={safeHrefUrl(asset.url)}
                            download={isExternal ? undefined : asset.name}
                            target={isExternal ? '_blank' : undefined}
                            rel={isExternal ? 'noopener noreferrer' : undefined}
                            title="Unduh"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                          {onSwitchMode && (
                            <button
                              type="button"
                              onClick={() => handleUseAssetInNews(asset)}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-50"
                            >
                              Pakai
                            </button>
                          )}
                          {confirmDeleteSingleId === asset.id ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSingleDeleteAsset(asset)}
                              className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                            >
                              Konfirmasi Hapus
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!isUnused || busy}
                              onClick={() => setConfirmDeleteSingleId(asset.id)}
                              title={isUnused ? 'Hapus aset' : 'Sedang digunakan'}
                              className="rounded border border-red-200 bg-white p-1 text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Asset Preview Modal */}
        {previewMediaAsset && (
          <div
            onClick={() => setPreviewMediaAsset(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <div className="min-w-0 pr-4">
                  <h3 className="truncate text-base font-bold text-slate-900">{previewMediaAsset.name}</h3>
                  <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                    {previewMediaAsset.fileType} · {previewMediaAsset.fileSize} · {previewMediaAsset.uploadedAt} · Oleh {previewMediaAsset.uploadedBy}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMediaAsset(null)}
                  aria-label="Tutup pratinjau"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {previewMediaAsset.kind === 'photo' ? (
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                    <img
                      src={previewMediaAsset.url}
                      alt={previewMediaAsset.caption || previewMediaAsset.name}
                      referrerPolicy="no-referrer"
                      className="max-h-[420px] w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-teal-700">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{previewMediaAsset.name}</p>
                        <p className="text-xs text-slate-500">
                          {previewMediaAsset.fileType} · {previewMediaAsset.fileSize}
                        </p>
                      </div>
                    </div>
                    {decodeTextPreview(previewMediaAsset.url) && (
                      <pre className="mt-4 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-700">
                        {decodeTextPreview(previewMediaAsset.url)}
                      </pre>
                    )}
                  </div>
                )}

                {previewMediaAsset.caption && (
                  <p className="text-xs text-slate-600">{previewMediaAsset.caption}</p>
                )}

                {(() => {
                  const refs = getAssetUsages(previewMediaAsset.url);
                  return (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-800">
                        Status Referensi:{' '}
                        {refs.length === 0 ? (
                          <span className="text-amber-700">Tidak Terpakai (dapat dihapus)</span>
                        ) : (
                          <span className="text-emerald-700">Digunakan pada {refs.length} konten aktif</span>
                        )}
                      </p>
                      {refs.length > 0 && (
                        <ul className="mt-1.5 space-y-1 text-slate-600">
                          {refs.map((ref, idx) => (
                            <li key={idx}>· {ref}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5 rounded-b-xl">
                <div className="flex items-center gap-2">
                  <a
                    href={safeHrefUrl(previewMediaAsset.url)}
                    download={/^https?:\/\//i.test(previewMediaAsset.url) ? undefined : previewMediaAsset.name}
                    target={/^https?:\/\//i.test(previewMediaAsset.url) ? '_blank' : undefined}
                    rel={/^https?:\/\//i.test(previewMediaAsset.url) ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-900 hover:text-white transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh / Buka Berkas
                  </a>
                  {onSwitchMode && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = previewMediaAsset;
                        setPreviewMediaAsset(null);
                        handleUseAssetInNews(target);
                      }}
                      className="rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                    >
                      Gunakan di Berita
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMediaAsset(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // PENGUMUMAN
  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      async () => {
        await api.adminCreateAnnouncement({ title: annTitle, content: annContent, priority: annPriority });
        setAnnTitle('');
        setAnnContent('');
      },
      'Pengumuman resmi berhasil diterbitkan & notifikasi dikirim ke seluruh anggota.',
      'Gagal menerbitkan pengumuman.'
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Manajemen Pengumuman Resmi</h1>
        <p className="text-sm text-slate-500">Pengumuman aktif akan tampil di Beranda Publik dan mengirimkan notifikasi ke seluruh anggota.</p>
      </div>
      {feedbackBanner}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form onSubmit={handleCreateAnnouncement} className="lg:col-span-5 space-y-3 rounded-xl border border-slate-200 bg-white p-6 self-start">
          <h2 className="text-base font-bold text-slate-900">Buat Pengumuman Baru</h2>
          <input type="text" required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Judul Pengumuman" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as 'penting' | 'reguler')} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="penting">Penting (Banner Beranda)</option>
            <option value="reguler">Reguler</option>
          </select>
          <textarea rows={4} required value={annContent} onChange={(e) => setAnnContent(e.target.value)} placeholder="Isi pengumuman..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-900 py-2.5 text-sm font-semibold text-white">
            Terbitkan Pengumuman
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {data.announcements.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <p className="text-xs font-semibold text-blue-900 uppercase">
                  {a.priority} · {a.publishedAt} · {a.active ? 'Aktif' : 'Diarsipkan'}
                </p>
                <h3 className="mt-1 text-sm font-bold text-slate-900">{a.title}</h3>
                <p className="mt-1 text-xs text-slate-600">{a.content}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.adminToggleAnnouncement(a.id, !a.active).then(() => undefined),
                    `Status pengumuman "${a.title}" diperbarui.`,
                    'Gagal mengubah status pengumuman.'
                  )
                }
                className="shrink-0 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {a.active ? 'Arsipkan' : 'Aktifkan'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
