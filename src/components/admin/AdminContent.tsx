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
  Filter,
  Tag,
} from 'lucide-react';
import { AdminOverviewResponse, api, isProtectedDownloadUrl } from '../../lib/api';
import { safeHrefUrl, safeImageUrl } from '../../lib/assetUrl';
import { getJakartaNowParts, shiftJakartaDaysIso, todayJakartaIso } from '../../lib/jakartaTime';
import { resolveHeroSettings } from '../../lib/heroSlides';
import { HeroSlideshowEditor } from './HeroSlideshowEditor';
import { AdminPkbPeriodsPanel } from './AdminPkbPeriodsPanel';
import {
  AnnouncementCategory,
  DocumentStatus,
  EventCategory,
  EventExecutionMode,
  MediaAsset,
  NewsArticle,
  NewsAttachment,
  NewsCategory,
  Poll,
  PollCategory,
  UnionDocument,
} from '../../types/spm';

const POLL_CATEGORIES: PollCategory[] = [
  'Kebijakan & PKB',
  'Kesejahteraan & K3',
  'Pemilihan Pengurus',
  'Musyawarah & Agenda',
  'Umum',
];

const DOCUMENT_CATEGORIES: UnionDocument['category'][] = [
  'AD/ART',
  'PKB',
  'Peraturan Perusahaan',
  'Notulen Rapat',
  'Formulir Advokasi',
];

const DOCUMENT_STATUSES: DocumentStatus[] = ['Berlaku', 'Draf', 'Arsip'];

const EVENT_EXECUTION_MODES: EventExecutionMode[] = ['Tatap Muka', 'Online', 'Hybrid'];

const ANNOUNCEMENT_CATEGORIES: AnnouncementCategory[] = [
  'Umum',
  'Perundingan & PKB',
  'K3 & Operasional',
  'Kesejahteraan & Iuran',
  'Keanggotaan',
  'Darurat / Penting',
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
  const [pollDeadline, setPollDeadline] = useState(() => shiftJakartaDaysIso(14));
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

  // Event (detailed management)
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evCat, setEvCat] = useState<EventCategory>('Rapat Anggota');
  const [evDate, setEvDate] = useState(() => shiftJakartaDaysIso(7));
  const [evTime, setEvTime] = useState('09:00 – 12:00 WIB');
  const [evLoc, setEvLoc] = useState('Aula Gedung Diklat');
  const [evQuota, setEvQuota] = useState(100);
  const [evMode, setEvMode] = useState<EventExecutionMode>('Tatap Muka');
  const [evMeetingLink, setEvMeetingLink] = useState('');
  const [evOrganizer, setEvOrganizer] = useState('Bidang Organisasi & Kaderisasi SPM');
  const [evSpeaker, setEvSpeaker] = useState('');
  const [evTargetScope, setEvTargetScope] = useState('Seluruh Anggota & Pengurus');
  const [evRegDeadline, setEvRegDeadline] = useState('');
  const [evAgendaText, setEvAgendaText] = useState('');
  const [evNotes, setEvNotes] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evStatus, setEvStatus] = useState<'terbuka' | 'penuh' | 'selesai'>('terbuka');
  const [evSearch, setEvSearch] = useState('');
  const [evCatFilter, setEvCatFilter] = useState<'Semua' | EventCategory>('Semua');
  const [evStatusFilter, setEvStatusFilter] = useState<'all' | 'terbuka' | 'penuh' | 'selesai'>('all');
  const [inspectEventId, setInspectEventId] = useState<string | null>(null);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);

  // Document (detailed management & filters)
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCat, setDocCat] = useState<UnionDocument['category']>('Notulen Rapat');
  const [docVer, setDocVer] = useState('v1.0');
  const [docNumber, setDocNumber] = useState('');
  const [docEffectiveDate, setDocEffectiveDate] = useState(() => todayJakartaIso());
  const [docIssuer, setDocIssuer] = useState('');
  const [docStatus, setDocStatus] = useState<DocumentStatus>('Berlaku');
  const [docFileSize, setDocFileSize] = useState('540 KB');
  const [docSum, setDocSum] = useState('');
  const [docContentPreview, setDocContentPreview] = useState('');
  const [docTagsInput, setDocTagsInput] = useState('');
  const [docAttachmentUrl, setDocAttachmentUrl] = useState('');
  const [docAttachmentName, setDocAttachmentName] = useState('');
  const [docMemberOnly, setDocMemberOnly] = useState(true);

  const [docSearch, setDocSearch] = useState('');
  const [docFilterCat, setDocFilterCat] = useState<'Semua' | UnionDocument['category']>('Semua');
  const [docFilterStatus, setDocFilterStatus] = useState<'all' | DocumentStatus>('all');
  const [docFilterAccess, setDocFilterAccess] = useState<'all' | 'member' | 'public'>('all');
  const [docFilterAttachment, setDocFilterAttachment] = useState<'all' | 'with' | 'without'>('all');
  const [docFilterDateFrom, setDocFilterDateFrom] = useState('');
  const [docFilterDateTo, setDocFilterDateTo] = useState('');
  const [docSortBy, setDocSortBy] = useState<'newest' | 'oldest' | 'title' | 'category'>('newest');
  const [docPreviewModal, setDocPreviewModal] = useState<UnionDocument | null>(null);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [docSubTab, setDocSubTab] = useState<'documents' | 'pkb'>('documents');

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
  const [newsPublishedAt, setNewsPublishedAt] = useState(() => todayJakartaIso());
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
  const [showHeroEditor, setShowHeroEditor] = useState(true);

  // Announcement (detailed management)
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPriority, setAnnPriority] = useState<'penting' | 'reguler'>('penting');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('Umum');
  const [annLetterNumber, setAnnLetterNumber] = useState('');
  const [annTargetAudience, setAnnTargetAudience] = useState('Seluruh Anggota & Karyawan');
  const [annIssuerName, setAnnIssuerName] = useState('Pengurus Inti SPM Farmasi');
  const [annValidUntil, setAnnValidUntil] = useState('');
  const [annSummary, setAnnSummary] = useState('');
  const [annAttachmentLabel, setAnnAttachmentLabel] = useState('');
  const [annAttachmentUrl, setAnnAttachmentUrl] = useState('');
  const [annActive, setAnnActive] = useState(true);
  const [annNotifyOnUpdate, setAnnNotifyOnUpdate] = useState(false);
  const [annSearch, setAnnSearch] = useState('');
  const [annStatusFilter, setAnnStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [annPriorityFilter, setAnnPriorityFilter] = useState<'all' | 'penting' | 'reguler'>('all');
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);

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
    setConfirmDeleteDocId(null);
    setDocPreviewModal(null);
    setConfirmDeleteEventId(null);
    setInspectEventId(null);
    setConfirmDeleteAnnId(null);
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

  const handleDownloadProtected = async (rawUrl: string, fallbackName = 'dokumen-spm.pdf') => {
    setErrorMsg('');
    try {
      await api.downloadProtectedFile(rawUrl, fallbackName);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunduh berkas dokumen.');
    }
  };

  if (mode === 'voting') {
    const todayIso = todayJakartaIso();

    const resetPollForm = () => {
      setEditingPollId(null);
      setPollTitle('');
      setPollDesc('');
      setPollCategory('Kebijakan & PKB');
      setPollDeadline(shiftJakartaDaysIso(14));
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
    const activeMemberCount = data.users.filter(
      (u) =>
        u.id !== 'usr-superadmin' &&
        u.username?.toLowerCase() !== 'administrator' &&
        u.memberId?.toUpperCase() !== 'SPM-ADM-0000' &&
        u.status === 'aktif'
    ).length;

    const resetEventForm = () => {
      setEditingEventId(null);
      setEvTitle('');
      setEvCat('Rapat Anggota');
      setEvDate(shiftJakartaDaysIso(7));
      setEvTime('09:00 – 12:00 WIB');
      setEvLoc('Aula Gedung Diklat');
      setEvQuota(100);
      setEvMode('Tatap Muka');
      setEvMeetingLink('');
      setEvOrganizer('Bidang Organisasi & Kaderisasi SPM');
      setEvSpeaker('');
      setEvTargetScope('Seluruh Anggota & Pengurus');
      setEvRegDeadline('');
      setEvAgendaText('');
      setEvNotes('');
      setEvDesc('');
      setEvStatus('terbuka');
    };

    const startEditEvent = (ev: (typeof data.events)[number]) => {
      setEditingEventId(ev.id);
      setEvTitle(ev.title);
      setEvCat(ev.category);
      setEvDate(ev.date);
      setEvTime(ev.time);
      setEvLoc(ev.location);
      setEvQuota(ev.quota);
      setEvMode(ev.mode || 'Tatap Muka');
      setEvMeetingLink(ev.meetingLink || '');
      setEvOrganizer(ev.organizer || '');
      setEvSpeaker(ev.speaker || '');
      setEvTargetScope(ev.targetScope || 'Seluruh Anggota & Pengurus');
      setEvRegDeadline(ev.registrationDeadline || '');
      setEvAgendaText((ev.agendaPoints || []).join('\n'));
      setEvNotes(ev.notes || '');
      setEvDesc(ev.description);
      setEvStatus(ev.status);
    };

    const parseAgendaLines = (raw: string): string[] =>
      raw
        .split('\n')
        .map((line) => line.replace(/^[-•*\d.)\s]+/, '').trim())
        .filter(Boolean);

    const handleSubmitEvent = async (e: React.FormEvent) => {
      e.preventDefault();
      if (evRegDeadline.trim() && evDate && evRegDeadline.trim() > evDate) {
        setErrorMsg('Batas pendaftaran tidak boleh melewati tanggal pelaksanaan kegiatan.');
        return;
      }
      const agendaPoints = parseAgendaLines(evAgendaText);
      const sharedPayload = {
        title: evTitle.trim(),
        category: evCat,
        date: evDate,
        time: evTime.trim(),
        location: evLoc.trim(),
        quota: Number(evQuota),
        mode: evMode,
        meetingLink: evMode !== 'Tatap Muka' ? evMeetingLink.trim() || undefined : undefined,
        organizer: evOrganizer.trim() || undefined,
        speaker: evSpeaker.trim() || undefined,
        targetScope: evTargetScope.trim() || undefined,
        registrationDeadline: evRegDeadline.trim() || undefined,
        agendaPoints,
        notes: evNotes.trim() || undefined,
        description: evDesc.trim(),
      };

      if (editingEventId) {
        await runAction(
          async () => {
            await api.adminUpdateEvent(editingEventId, {
              ...sharedPayload,
              status: evStatus,
            });
            resetEventForm();
          },
          'Agenda kegiatan berhasil diperbarui.',
          'Gagal memperbarui agenda kegiatan.'
        );
      } else {
        await runAction(
          async () => {
            await api.adminCreateEvent(sharedPayload);
            resetEventForm();
          },
          'Agenda kegiatan baru berhasil disimpan.',
          'Gagal menyimpan agenda kegiatan.'
        );
      }
    };

    const filteredEvents = data.events.filter((ev) => {
      if (evCatFilter !== 'Semua' && ev.category !== evCatFilter) return false;
      if (evStatusFilter !== 'all' && ev.status !== evStatusFilter) return false;
      if (evSearch.trim()) {
        const q = evSearch.trim().toLowerCase();
        const hit =
          ev.title.toLowerCase().includes(q) ||
          ev.location.toLowerCase().includes(q) ||
          ev.description.toLowerCase().includes(q) ||
          (ev.organizer || '').toLowerCase().includes(q) ||
          (ev.speaker || '').toLowerCase().includes(q) ||
          (ev.targetScope || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const inspectEvent = inspectEventId ? data.events.find((e) => e.id === inspectEventId) || null : null;

    const handleExportEventParticipantsCsv = (ev: (typeof data.events)[number]) => {
      const headers = ['Jenis Peserta', 'No Anggota', 'Nama', 'Departemen', 'Shift / Email'];
      const memberRows = ev.registeredUserIds.map((uid) => {
        const member = data.users.find((u) => u.id === uid);
        const dept = member ? data.departments.find((d) => d.id === member.departmentId)?.name || '-' : '-';
        return [
          'Anggota SPM',
          member?.memberId || uid,
          member?.name || 'Anggota Terdaftar',
          dept,
          member?.shift || '-',
        ];
      });
      const guestRows = ev.registeredGuests.map((g) => [
        'Tamu/Umum',
        '-',
        g.name,
        g.department,
        g.email,
      ]);
      const lines = [headers, ...memberRows, ...guestRows].map((row) =>
        row.map((cell) => sanitizeCsvCell(cell)).join(',')
      );
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `peserta-${ev.id}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    };

    const editingEventObj = editingEventId ? data.events.find((e) => e.id === editingEventId) : null;
    const minEditQuota = editingEventObj
      ? Math.max(1, editingEventObj.registeredUserIds.length + editingEventObj.registeredGuests.length)
      : 1;

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Agenda Kegiatan</h1>
          <p className="text-sm text-slate-500">
            Publikasikan, kelola format pelaksanaan, susunan acara, penanggung jawab, dan pantau daftar peserta kegiatan serikat.
          </p>
        </div>
        {feedbackBanner}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form onSubmit={handleSubmitEvent} className="lg:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingEventId ? 'Ubah Agenda Kegiatan' : 'Tambah Agenda Kegiatan'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {editingEventId
                    ? 'Perbarui jadwal, kuota, format pelaksanaan, maupun susunan acara.'
                    : 'Lengkapi rincian jadwal, sasaran peserta, format, dan susunan materi.'}
                </p>
              </div>
              {editingEventId && (
                <button
                  type="button"
                  onClick={resetEventForm}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Batal
                </button>
              )}
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                1. Identitas &amp; Sasaran Kegiatan
              </p>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Kegiatan <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Contoh: Sosialisasi PKB Periode 2026–2028"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori Kegiatan</label>
                  <select
                    value={evCat}
                    onChange={(e) => setEvCat(e.target.value as EventCategory)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Rapat Anggota">Rapat Anggota</option>
                    <option value="Rapat Pengurus">Rapat Pengurus</option>
                    <option value="Musyawarah">Musyawarah</option>
                    <option value="Pendidikan dan Pelatihan">Pendidikan dan Pelatihan</option>
                    <option value="Kegiatan Sosial">Kegiatan Sosial</option>
                    <option value="Aksi Organisasi">Aksi Organisasi</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Sasaran Peserta</label>
                  {(() => {
                    const standardEventScopes = [
                      'Seluruh Anggota & Pengurus',
                      'Pengurus & Koordinator Unit',
                      'Perwakilan Shift & Departemen',
                      'Terbuka untuk Umum / Karyawan',
                      ...data.departments.filter((d) => d.active).map((d) => `Unit ${d.name}`),
                    ];
                    const hasCustomEventScope = Boolean(
                      evTargetScope && !standardEventScopes.includes(evTargetScope)
                    );
                    return (
                      <select
                        value={evTargetScope || 'Seluruh Anggota & Pengurus'}
                        onChange={(e) => setEvTargetScope(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                      >
                        <option value="Seluruh Anggota & Pengurus">Seluruh Anggota &amp; Pengurus</option>
                        <option value="Pengurus & Koordinator Unit">Pengurus &amp; Koordinator Unit</option>
                        <option value="Perwakilan Shift & Departemen">Perwakilan Shift &amp; Departemen</option>
                        <option value="Terbuka untuk Umum / Karyawan">Terbuka untuk Umum / Karyawan</option>
                        {data.departments
                          .filter((d) => d.active)
                          .map((d) => (
                            <option key={d.id} value={`Unit ${d.name}`}>
                              Unit {d.name}
                            </option>
                          ))}
                        {hasCustomEventScope && (
                          <option value={evTargetScope}>{evTargetScope}</option>
                        )}
                      </select>
                    );
                  })()}
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                2. Jadwal, Format &amp; Kuota
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tanggal Pelaksanaan <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Batas Pendaftaran (Opsional)
                  </label>
                  <input
                    type="date"
                    max={evDate || undefined}
                    value={evRegDeadline}
                    onChange={(e) => setEvRegDeadline(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Waktu / Jam <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={evTime}
                    onChange={(e) => setEvTime(e.target.value)}
                    placeholder="09:00 – 12:00 WIB"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Format Pelaksanaan</label>
                  <select
                    value={evMode}
                    onChange={(e) => setEvMode(e.target.value as EventExecutionMode)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    {EVENT_EXECUTION_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Lokasi / Ruang <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={evLoc}
                    onChange={(e) => setEvLoc(e.target.value)}
                    placeholder="Aula Gedung Diklat / Ruang Rapat 2"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Kuota <span className="text-red-600">*</span>
                    </label>
                    {activeMemberCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setEvQuota(Math.max(minEditQuota, activeMemberCount))}
                        className="text-[10px] font-semibold text-blue-900 hover:underline"
                      >
                        {activeMemberCount} Aktif
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={minEditQuota}
                    max={10000}
                    required
                    value={evQuota}
                    onChange={(e) => setEvQuota(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              {evMode !== 'Tatap Muka' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tautan Rapat Online (Zoom / Meet)
                  </label>
                  <input
                    type="url"
                    value={evMeetingLink}
                    onChange={(e) => setEvMeetingLink(e.target.value)}
                    placeholder="https://meet.google.com/xxx-xxxx-xxx"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                3. Penanggung Jawab &amp; Susunan Acara
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Penanggung Jawab / Panitia
                  </label>
                  <input
                    type="text"
                    value={evOrganizer}
                    onChange={(e) => setEvOrganizer(e.target.value)}
                    placeholder="Bidang Organisasi & Kaderisasi"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Narasumber / Pemimpin Rapat
                  </label>
                  <input
                    type="text"
                    value={evSpeaker}
                    onChange={(e) => setEvSpeaker(e.target.value)}
                    placeholder="Ketua Umum / Tim Advokasi"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              {editingEventId && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Status Agenda</label>
                  <select
                    value={evStatus}
                    onChange={(e) => setEvStatus(e.target.value as 'terbuka' | 'penuh' | 'selesai')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="terbuka">Terbuka (Menerima Pendaftaran)</option>
                    <option value="penuh">Penuh</option>
                    <option value="selesai">Selesai / Terlaksana</option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Poin Susunan Acara / Materi (1 baris per poin)
                </label>
                <textarea
                  rows={3}
                  value={evAgendaText}
                  onChange={(e) => setEvAgendaText(e.target.value)}
                  placeholder={'Pembukaan & Sambutan Ketua SPM\nPemaparan Materi Utama\nSesi Tanya Jawab & Rekomendasi'}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Deskripsi Lengkap Agenda <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  placeholder="Uraikan tujuan, latar belakang, serta manfaat kegiatan bagi anggota..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Persyaratan / Catatan Peserta (Opsional)
                </label>
                <input
                  type="text"
                  value={evNotes}
                  onChange={(e) => setEvNotes(e.target.value)}
                  placeholder="Mis. Membawa ID Card / KTA atau berpakaian seragam kerja"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-blue-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
            >
              {busy
                ? 'Menyimpan...'
                : editingEventId
                  ? 'Simpan Perubahan Agenda'
                  : 'Simpan & Publikasikan Agenda'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-12 sm:items-center">
              <div className="relative sm:col-span-5">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={evSearch}
                  onChange={(e) => setEvSearch(e.target.value)}
                  placeholder="Cari judul, lokasi, panitia, atau narasumber..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <select
                value={evCatFilter}
                onChange={(e) => setEvCatFilter(e.target.value as 'Semua' | EventCategory)}
                className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Kategori ({data.events.length})</option>
                <option value="Rapat Anggota">Rapat Anggota</option>
                <option value="Rapat Pengurus">Rapat Pengurus</option>
                <option value="Musyawarah">Musyawarah</option>
                <option value="Pendidikan dan Pelatihan">Pendidikan dan Pelatihan</option>
                <option value="Kegiatan Sosial">Kegiatan Sosial</option>
                <option value="Aksi Organisasi">Aksi Organisasi</option>
              </select>
              <select
                value={evStatusFilter}
                onChange={(e) =>
                  setEvStatusFilter(e.target.value as 'all' | 'terbuka' | 'penuh' | 'selesai')
                }
                className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
              >
                <option value="all">Semua Status</option>
                <option value="terbuka">Terbuka</option>
                <option value="penuh">Penuh</option>
                <option value="selesai">Selesai</option>
              </select>
            </div>

            {filteredEvents.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Tidak ada agenda kegiatan yang sesuai dengan filter.
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const totalParticipants = ev.registeredUserIds.length + ev.registeredGuests.length;
                const safeMeetingHref = ev.meetingLink ? safeHrefUrl(ev.meetingLink) : '';
                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl border bg-white p-5 ${
                      editingEventId === ev.id ? 'border-blue-900 ring-1 ring-blue-900/15' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-900">
                            {ev.category}
                          </span>
                          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700">
                            {ev.mode || 'Tatap Muka'}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 uppercase ${
                              ev.status === 'terbuka'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : ev.status === 'penuh'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {ev.status}
                          </span>
                          <span className="font-mono text-slate-500">{ev.date}</span>
                        </div>
                        <h3 className="mt-2 text-sm font-bold text-slate-900">{ev.title}</h3>
                        <p className="mt-1 text-xs text-slate-600">
                          {ev.time} · {ev.location} · Kuota:{' '}
                          <span className="font-mono font-semibold tabular-nums text-slate-800">
                            {totalParticipants}/{ev.quota}
                          </span>
                        </p>
                        {(ev.targetScope || ev.organizer || ev.speaker || ev.registrationDeadline) && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            {[
                              ev.targetScope ? `Sasaran: ${ev.targetScope}` : '',
                              ev.organizer ? `PJ: ${ev.organizer}` : '',
                              ev.speaker ? `Narasumber: ${ev.speaker}` : '',
                              ev.registrationDeadline ? `Batas Daftar: ${ev.registrationDeadline}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                        <p className="mt-2 text-xs text-slate-600 leading-relaxed">{ev.description}</p>
                        {ev.agendaPoints && ev.agendaPoints.length > 0 && (
                          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">
                            {ev.agendaPoints.slice(0, 4).map((pt, idx) => (
                              <li key={idx}>{pt}</li>
                            ))}
                            {ev.agendaPoints.length > 4 && (
                              <li className="text-slate-400">+{ev.agendaPoints.length - 4} poin susunan acara lainnya</li>
                            )}
                          </ul>
                        )}
                        {(ev.notes || safeMeetingHref) && (
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                            {safeMeetingHref && (
                              <a
                                href={safeMeetingHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-blue-900 hover:underline"
                              >
                                <Link2 className="h-3 w-3" />
                                Tautan Rapat Online
                              </a>
                            )}
                            {ev.notes && <span className="text-slate-500">Catatan: {ev.notes}</span>}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectEventId(ev.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Peserta
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditEvent(ev)}
                          title="Ubah Agenda"
                          className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {confirmDeleteEventId === ev.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction(
                                  async () => {
                                    await api.adminDeleteEvent(ev.id);
                                    setConfirmDeleteEventId(null);
                                  },
                                  `Agenda "${ev.title}" berhasil dihapus.`,
                                  'Gagal menghapus agenda.'
                                )
                              }
                              className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                            >
                              Yakin
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEventId(null)}
                              className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEventId(ev.id)}
                            title="Hapus Agenda"
                            className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Participant Roster Modal */}
        {inspectEvent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
                <div>
                  <p className="text-xs font-semibold text-blue-900">{inspectEvent.category} · {inspectEvent.date}</p>
                  <h3 className="text-base font-bold text-slate-900">Daftar Peserta: {inspectEvent.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectEventId(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="overflow-y-auto p-6 space-y-5">
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Anggota Terdaftar ({inspectEvent.registeredUserIds.length})
                  </h4>
                  {inspectEvent.registeredUserIds.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada anggota terdaftar.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {inspectEvent.registeredUserIds.map((uid) => {
                        const member = data.users.find((u) => u.id === uid);
                        const deptName = member
                          ? data.departments.find((d) => d.id === member.departmentId)?.name || '-'
                          : '-';
                        return (
                          <div key={uid} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                            <div>
                              <p className="font-semibold text-slate-900">{member?.name || uid}</p>
                              <p className="text-slate-500">{deptName} · {member?.shift || '-'}</p>
                            </div>
                            <span className="font-mono font-semibold text-blue-900">{member?.memberId || '-'}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Peserta Tamu / Umum ({inspectEvent.registeredGuests.length})
                  </h4>
                  {inspectEvent.registeredGuests.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada peserta tamu.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {inspectEvent.registeredGuests.map((guest, idx) => (
                        <div key={`${guest.email}-${idx}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">{guest.name}</p>
                            <p className="text-slate-500">{guest.department}</p>
                          </div>
                          <span className="font-mono text-slate-600">{guest.email}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
                <button
                  type="button"
                  onClick={() => handleExportEventParticipantsCsv(inspectEvent)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                >
                  <Download className="h-3.5 w-3.5" />
                  Ekspor CSV Peserta
                </button>
                <button
                  type="button"
                  onClick={() => setInspectEventId(null)}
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

  if (mode === 'dokumen') {
    const todayIso = todayJakartaIso();
    const docsList = data.documents ?? [];
    const mediaDocsAndPhotos = (data.mediaAssets ?? []).filter(
      (m) => m.kind === 'document' || m.kind === 'photo'
    );

    const resetDocForm = () => {
      setEditingDocId(null);
      setDocTitle('');
      setDocCat('Notulen Rapat');
      setDocVer('v1.0');
      setDocNumber('');
      setDocEffectiveDate(todayIso);
      setDocIssuer('');
      setDocStatus('Berlaku');
      setDocFileSize('540 KB');
      setDocSum('');
      setDocContentPreview('');
      setDocTagsInput('');
      setDocAttachmentUrl('');
      setDocAttachmentName('');
      setDocMemberOnly(true);
    };

    const startEditDoc = (doc: UnionDocument) => {
      setEditingDocId(doc.id);
      setDocTitle(doc.title);
      setDocCat(doc.category);
      setDocVer(doc.version || 'v1.0');
      setDocNumber(doc.documentNumber || '');
      setDocEffectiveDate(doc.effectiveDate || doc.updatedAt || todayIso);
      setDocIssuer(doc.issuer || '');
      setDocStatus(doc.status || 'Berlaku');
      setDocFileSize(doc.fileSize || '540 KB');
      setDocSum(doc.summary || '');
      setDocContentPreview(doc.contentPreview || '');
      setDocTagsInput((doc.tags || []).join(', '));
      setDocAttachmentUrl(doc.attachmentUrl || '');
      setDocAttachmentName(doc.attachmentName || '');
      setDocMemberOnly(Boolean(doc.memberOnly));
      setErrorMsg('');
      setNoticeMsg('');
    };

    const handleUploadDocAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) {
        setErrorMsg('Ukuran berkas lampiran dokumen maksimal 3 MB.');
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        setDocAttachmentUrl(dataUrl);
        setDocAttachmentName(file.name);
        setDocFileSize(formatFileSize(file.size));
        setErrorMsg('');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca berkas lampiran.');
      }
    };

    const handleCreateOrUpdateDoc = async (e: React.FormEvent) => {
      e.preventDefault();
      const parsedTags = docTagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const payload = {
        title: docTitle.trim(),
        category: docCat,
        version: docVer.trim() || 'v1.0',
        documentNumber: docNumber.trim(),
        effectiveDate: docEffectiveDate || undefined,
        issuer: docIssuer.trim(),
        status: docStatus,
        fileSize: docFileSize.trim() || '540 KB',
        summary: docSum.trim(),
        contentPreview: docContentPreview.trim() || docSum.trim(),
        tags: parsedTags,
        attachmentUrl: docAttachmentUrl.trim(),
        attachmentName: docAttachmentName.trim(),
        memberOnly: docMemberOnly,
      };

      if (editingDocId) {
        await runAction(
          async () => {
            await api.adminUpdateDocument(editingDocId, payload);
            resetDocForm();
          },
          `Dokumen "${payload.title}" berhasil diperbarui.`,
          'Gagal memperbarui dokumen.'
        );
      } else {
        await runAction(
          async () => {
            await api.adminCreateDocument(payload);
            resetDocForm();
          },
          `Dokumen resmi "${payload.title}" berhasil ditambahkan.`,
          'Gagal menambahkan dokumen.'
        );
      }
    };

    const filteredDocuments = docsList
      .filter((doc) => {
        const effectiveStatus: DocumentStatus = doc.status || 'Berlaku';
        if (docFilterCat !== 'Semua' && doc.category !== docFilterCat) return false;
        if (docFilterStatus !== 'all' && effectiveStatus !== docFilterStatus) return false;
        if (docFilterAccess === 'member' && !doc.memberOnly) return false;
        if (docFilterAccess === 'public' && doc.memberOnly) return false;
        if (docFilterAttachment === 'with' && !doc.attachmentUrl) return false;
        if (docFilterAttachment === 'without' && Boolean(doc.attachmentUrl)) return false;

        const docDate = (doc.effectiveDate || doc.updatedAt || '').slice(0, 10);
        if (docFilterDateFrom && (!docDate || docDate < docFilterDateFrom)) return false;
        if (docFilterDateTo && (!docDate || docDate > docFilterDateTo)) return false;

        const q = docSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          doc.title.toLowerCase().includes(q) ||
          (doc.documentNumber || '').toLowerCase().includes(q) ||
          doc.category.toLowerCase().includes(q) ||
          doc.version.toLowerCase().includes(q) ||
          (doc.issuer || '').toLowerCase().includes(q) ||
          doc.summary.toLowerCase().includes(q) ||
          (doc.contentPreview || '').toLowerCase().includes(q) ||
          (doc.tags || []).some((tag) => tag.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (docSortBy === 'title') return a.title.localeCompare(b.title, 'id');
        if (docSortBy === 'category') {
          return a.category.localeCompare(b.category, 'id') || a.title.localeCompare(b.title, 'id');
        }
        const dateA = a.effectiveDate || a.updatedAt || '';
        const dateB = b.effectiveDate || b.updatedAt || '';
        if (docSortBy === 'oldest') return dateA.localeCompare(dateB);
        return dateB.localeCompare(dateA);
      });

    const activeFilterCount =
      (docSearch.trim() ? 1 : 0) +
      (docFilterCat !== 'Semua' ? 1 : 0) +
      (docFilterStatus !== 'all' ? 1 : 0) +
      (docFilterAccess !== 'all' ? 1 : 0) +
      (docFilterAttachment !== 'all' ? 1 : 0) +
      (docFilterDateFrom ? 1 : 0) +
      (docFilterDateTo ? 1 : 0) +
      (docSortBy !== 'newest' ? 1 : 0);

    const resetDocFilters = () => {
      setDocSearch('');
      setDocFilterCat('Semua');
      setDocFilterStatus('all');
      setDocFilterAccess('all');
      setDocFilterAttachment('all');
      setDocFilterDateFrom('');
      setDocFilterDateTo('');
      setDocSortBy('newest');
    };

    const handleExportDocsCsv = () => {
      if (filteredDocuments.length === 0) return;
      const headers = [
        'Nomor Dokumen',
        'Judul Dokumen',
        'Kategori',
        'Versi',
        'Status',
        'Akses',
        'Tanggal Berlaku',
        'Diperbarui',
        'Penyusun / Penanggung Jawab',
        'Ukuran Berkas',
        'Tag',
        'Ringkasan',
      ];
      const rows = filteredDocuments.map((d) => [
        d.documentNumber || '-',
        d.title,
        d.category,
        d.version,
        d.status || 'Berlaku',
        d.memberOnly ? 'Khusus Anggota' : 'Publik',
        d.effectiveDate || '-',
        d.updatedAt,
        d.issuer || '-',
        d.fileSize,
        (d.tags || []).join('; ') || '-',
        d.summary,
      ]);
      const csv =
        '\uFEFF' + [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dokumen-resmi-spm-${todayIso}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setNoticeMsg(`Berhasil mengekspor ${filteredDocuments.length} metadata dokumen ke file CSV.`);
    };

    const activeDocsCount = docsList.filter((d) => (d.status || 'Berlaku') === 'Berlaku').length;
    const memberOnlyCount = docsList.filter((d) => d.memberOnly).length;
    const draftOrArchiveCount = docsList.filter((d) => d.status === 'Draf' || d.status === 'Arsip').length;
    const withAttachmentCount = docsList.filter((d) => Boolean(d.attachmentUrl)).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Manajemen Dokumen Resmi &amp; PKB</h1>
            <p className="text-sm text-slate-500">
              Kelola arsip AD/ART, peraturan perusahaan, notulen, serta periode PKB 2024–2026, 2026–2028, dan seterusnya.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setDocSubTab('documents')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                docSubTab === 'documents'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Arsip Dokumen ({docsList.length})
            </button>
            <button
              type="button"
              onClick={() => setDocSubTab('pkb')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                docSubTab === 'pkb'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Periode PKB &amp; Info Ketenagakerjaan ({(data.pkbPeriods || []).length})
            </button>
          </div>
        </div>

        {docSubTab === 'pkb' ? (
          <AdminPkbPeriodsPanel data={data} onRefresh={onRefresh} />
        ) : (
          <>
            {feedbackBanner}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateOrUpdateDoc}
            className="lg:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingDocId ? 'Edit Dokumen Resmi' : 'Tambah Dokumen Resmi'}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingDocId
                    ? 'Perbarui metadata, naskah pokok, status berlaku, atau berkas lampiran dokumen.'
                    : 'Lengkapi identitas, klasifikasi, naskah pokok, dan akses dokumen.'}
                </p>
              </div>
              {editingDocId && (
                <button
                  type="button"
                  onClick={resetDocForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Batal Edit
                </button>
              )}
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                1. Identitas &amp; Klasifikasi Dokumen
              </p>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Judul Dokumen <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Contoh: Perjanjian Kerja Bersama (PKB) 2026–2028"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nomor Dokumen / SK
                  </label>
                  <input
                    type="text"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    placeholder="SK-SPM/PKB/2026/01"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Versi / Edisi
                  </label>
                  <input
                    type="text"
                    value={docVer}
                    onChange={(e) => setDocVer(e.target.value)}
                    placeholder="v1.0 / Edisi VII"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Kategori <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={docCat}
                    onChange={(e) => setDocCat(e.target.value as UnionDocument['category'])}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    {DOCUMENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Status Dokumen
                  </label>
                  <select
                    value={docStatus}
                    onChange={(e) => setDocStatus(e.target.value as DocumentStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    {DOCUMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tanggal Berlaku / Ditetapkan
                  </label>
                  <input
                    type="date"
                    value={docEffectiveDate}
                    onChange={(e) => setDocEffectiveDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Penyusun / Penanggung Jawab
                  </label>
                  <input
                    type="text"
                    value={docIssuer}
                    onChange={(e) => setDocIssuer(e.target.value)}
                    placeholder="Bidang Advokasi & Hukum"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                2. Ringkasan, Naskah &amp; Kata Kunci
              </p>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Ringkasan Eksekutif <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={docSum}
                  onChange={(e) => setDocSum(e.target.value)}
                  placeholder="Ringkasan singkat tujuan dan ruang lingkup dokumen..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kutipan / Naskah Pokok Lengkap (Opsional)
                </label>
                <textarea
                  rows={4}
                  value={docContentPreview}
                  onChange={(e) => setDocContentPreview(e.target.value)}
                  placeholder="Salinan pasal penting, keputusan rapat, atau isi lengkap dokumen (otomatis memakai ringkasan jika dikosongkan)..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Kata Kunci / Tag (pisahkan dengan koma)
                </label>
                <input
                  type="text"
                  value={docTagsInput}
                  onChange={(e) => setDocTagsInput(e.target.value)}
                  placeholder="Contoh: PKB, lembur, cuti tahunan, K3"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                3. Lampiran Berkas &amp; Hak Akses
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50">
                  <Upload className="h-3.5 w-3.5" />
                  Unggah Berkas (Maks 3 MB)
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp"
                    onChange={handleUploadDocAttachment}
                    className="hidden"
                  />
                </label>
                <div>
                  <input
                    type="text"
                    value={docFileSize}
                    onChange={(e) => setDocFileSize(e.target.value)}
                    placeholder="Ukuran (mis. 1.4 MB)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              {mediaDocsAndPhotos.length > 0 && (
                <select
                  value={mediaDocsAndPhotos.some((m) => m.url === docAttachmentUrl) ? docAttachmentUrl : ''}
                  onChange={(e) => {
                    const selected = mediaDocsAndPhotos.find((m) => m.url === e.target.value);
                    if (selected) {
                      setDocAttachmentUrl(selected.url);
                      setDocAttachmentName(selected.name);
                      if (selected.fileSize) setDocFileSize(selected.fileSize);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="">-- Atau pilih berkas dari Galeri Media SPM --</option>
                  {mediaDocsAndPhotos.map((asset) => (
                    <option key={asset.id} value={asset.url}>
                      {asset.name} ({asset.fileSize})
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={docAttachmentUrl.startsWith('data:') ? '' : docAttachmentUrl}
                  onChange={(e) => {
                    setDocAttachmentUrl(e.target.value);
                    if (!docAttachmentName.trim()) {
                      setDocAttachmentName('Lampiran Dokumen');
                    }
                  }}
                  placeholder={
                    docAttachmentUrl.startsWith('data:')
                      ? `Berkas lokal terpasang: ${docAttachmentName || 'Lampiran'}`
                      : 'Tautan lampiran eksternal (https://... atau /assets/...)'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
                {docAttachmentUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setDocAttachmentUrl('');
                      setDocAttachmentName('');
                    }}
                    title="Hapus lampiran"
                    className="rounded-lg border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {docAttachmentUrl && (
                <div className="flex items-center justify-between gap-2 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
                  <span className="truncate font-medium">
                    Lampiran aktif: {docAttachmentName || 'Tautan Dokumen'} ({docFileSize})
                  </span>
                  {safeHrefUrl(docAttachmentUrl) !== '#' &&
                    (isProtectedDownloadUrl(docAttachmentUrl) ? (
                      <button
                        type="button"
                        onClick={() => handleDownloadProtected(docAttachmentUrl, docAttachmentName || 'dokumen-spm.pdf')}
                        className="shrink-0 font-semibold text-emerald-900 underline"
                      >
                        Cek Berkas
                      </button>
                    ) : (
                      <a
                        href={safeHrefUrl(docAttachmentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={docAttachmentName || undefined}
                        className="shrink-0 font-semibold text-emerald-900 underline"
                      >
                        Cek Berkas
                      </a>
                    ))}
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={docMemberOnly}
                  onChange={(e) => setDocMemberOnly(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span>
                  <span className="block font-semibold text-slate-900">
                    Khusus Anggota Terdaftar (Portal Anggota)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Hilangkan centang jika dokumen boleh dibaca pengunjung umum di halaman profil organisasi.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-lg bg-blue-900 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                {editingDocId ? 'Simpan Perubahan' : 'Simpan Dokumen'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={resetDocForm}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium text-slate-500">Total Dokumen</p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {docsList.length}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <p className="text-[11px] font-medium text-emerald-700">Status Berlaku</p>
                <p className="mt-1 font-mono text-xl font-bold text-emerald-900 tabular-nums">
                  {activeDocsCount}
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                <p className="text-[11px] font-medium text-blue-800">Khusus Anggota</p>
                <p className="mt-1 font-mono text-xl font-bold text-blue-900 tabular-nums">
                  {memberOnlyCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-medium text-slate-500">Draf / Lampiran</p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {draftOrArchiveCount}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {withAttachmentCount} berkas
                  </span>
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-blue-900" />
                  <h3 className="text-sm font-bold text-slate-900">Filter Detail Dokumen</h3>
                  {activeFilterCount > 0 && (
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-900">
                      {activeFilterCount} filter aktif
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetDocFilters}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Filter
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={filteredDocuments.length === 0}
                    onClick={handleExportDocsCsv}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Ekspor CSV
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Cari judul, nomor dokumen, isi pasal, penyusun, atau kata kunci..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-8 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
                />
                {docSearch && (
                  <button
                    type="button"
                    onClick={() => setDocSearch('')}
                    className="absolute top-2 right-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['Semua', ...DOCUMENT_CATEGORIES] as const).map((cat) => {
                  const count =
                    cat === 'Semua'
                      ? docsList.length
                      : docsList.filter((d) => d.category === cat).length;
                  const active = docFilterCat === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDocFilterCat(cat)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-blue-900 bg-blue-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Status Dokumen
                  </label>
                  <select
                    value={docFilterStatus}
                    onChange={(e) => setDocFilterStatus(e.target.value as 'all' | DocumentStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="all">Semua Status</option>
                    <option value="Berlaku">Berlaku</option>
                    <option value="Draf">Draf</option>
                    <option value="Arsip">Arsip</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Hak Akses
                  </label>
                  <select
                    value={docFilterAccess}
                    onChange={(e) =>
                      setDocFilterAccess(e.target.value as 'all' | 'member' | 'public')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="all">Semua Akses</option>
                    <option value="member">Khusus Anggota</option>
                    <option value="public">Publik</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Lampiran Berkas
                  </label>
                  <select
                    value={docFilterAttachment}
                    onChange={(e) =>
                      setDocFilterAttachment(e.target.value as 'all' | 'with' | 'without')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="all">Semua Dokumen</option>
                    <option value="with">Ada Lampiran Berkas</option>
                    <option value="without">Tanpa Lampiran</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Tanggal Dari
                  </label>
                  <input
                    type="date"
                    value={docFilterDateFrom}
                    onChange={(e) => setDocFilterDateFrom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Tanggal Sampai
                  </label>
                  <input
                    type="date"
                    value={docFilterDateTo}
                    onChange={(e) => setDocFilterDateTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono focus:border-blue-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    Urutkan Daftar
                  </label>
                  <select
                    value={docSortBy}
                    onChange={(e) =>
                      setDocSortBy(e.target.value as 'newest' | 'oldest' | 'title' | 'category')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="newest">Terbaru</option>
                    <option value="oldest">Terlama</option>
                    <option value="title">Judul (A–Z)</option>
                    <option value="category">Kategori (A–Z)</option>
                  </select>
                </div>
              </div>

              <p className="border-t border-slate-100 pt-2 text-xs text-slate-500">
                Menampilkan <strong className="text-slate-900">{filteredDocuments.length}</strong> dari{' '}
                <strong className="text-slate-900">{docsList.length}</strong> dokumen resmi.
              </p>
            </div>

            {filteredDocuments.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                <FileText className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  Tidak ada dokumen yang cocok dengan filter saat ini.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Ubah kata kunci pencarian atau reset filter untuk melihat seluruh arsip dokumen.
                </p>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetDocFilters}
                    className="mt-3 inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Semua Filter
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredDocuments.map((doc) => {
                  const effectiveStatus: DocumentStatus = doc.status || 'Berlaku';
                  const statusClass =
                    effectiveStatus === 'Berlaku'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : effectiveStatus === 'Draf'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-slate-100 text-slate-600';
                  const safeAttachment = doc.attachmentUrl ? safeHrefUrl(doc.attachmentUrl) : '#';
                  const isEditingThis = editingDocId === doc.id;
                  const isConfirmingDelete = confirmDeleteDocId === doc.id;

                  return (
                    <div
                      key={doc.id}
                      className={`rounded-xl border bg-white p-5 transition-colors ${
                        isEditingThis ? 'border-blue-400 bg-blue-50/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-semibold text-blue-900">
                              {doc.category}
                            </span>
                            <span className={`rounded border px-2 py-0.5 font-semibold ${statusClass}`}>
                              {effectiveStatus}
                            </span>
                            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700">
                              {doc.version} · {doc.fileSize}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${
                                doc.memberOnly
                                  ? 'border-purple-200 bg-purple-50 text-purple-800'
                                  : 'border-teal-200 bg-teal-50 text-teal-800'
                              }`}
                            >
                              {doc.memberOnly ? (
                                <>
                                  <Lock className="h-3 w-3" />
                                  Khusus Anggota
                                </>
                              ) : (
                                <>
                                  <Unlock className="h-3 w-3" />
                                  Publik
                                </>
                              )}
                            </span>
                            {doc.documentNumber && (
                              <span className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700">
                                No: {doc.documentNumber}
                              </span>
                            )}
                          </div>

                          <h3 className="text-sm font-bold text-slate-900">{doc.title}</h3>
                          <p className="text-xs leading-relaxed text-slate-600">{doc.summary}</p>

                          {(doc.tags || []).length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <Tag className="h-3 w-3 text-slate-400" />
                              {(doc.tags || []).map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => setDocSearch(tag)}
                                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-900"
                                >
                                  #{tag}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Calendar className="h-3 w-3" />
                              {doc.effectiveDate
                                ? `Berlaku ${doc.effectiveDate}`
                                : `Diperbarui ${doc.updatedAt}`}
                            </span>
                            {doc.issuer && <span>Penyusun: {doc.issuer}</span>}
                            {doc.attachmentUrl && (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                <Paperclip className="h-3 w-3" />
                                {doc.attachmentName || 'Berkas Terlampir'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDocPreviewModal(doc)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3 w-3" />
                            Baca
                          </button>

                          {safeAttachment !== '#' &&
                            (isProtectedDownloadUrl(doc.attachmentUrl) ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDownloadProtected(
                                    doc.attachmentUrl!,
                                    doc.attachmentName || `${doc.title}.pdf`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                              >
                                <Download className="h-3 w-3" />
                                Unduh
                              </button>
                            ) : (
                              <a
                                href={safeAttachment}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={doc.attachmentName || undefined}
                                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                              >
                                <Download className="h-3 w-3" />
                                Unduh
                              </a>
                            ))}

                          <button
                            type="button"
                            onClick={() => startEditDoc(doc)}
                            className="inline-flex items-center gap-1 rounded border border-blue-200 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-50"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>

                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-0.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    async () => {
                                      await api.adminDeleteDocument(doc.id);
                                      if (editingDocId === doc.id) resetDocForm();
                                      setConfirmDeleteDocId(null);
                                    },
                                    `Dokumen "${doc.title}" berhasil dihapus.`,
                                    'Gagal menghapus dokumen.'
                                  )
                                }
                                className="text-[11px] font-bold text-red-700 hover:underline disabled:opacity-50"
                              >
                                Konfirmasi Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDocId(null)}
                                className="text-[11px] text-slate-600 hover:text-slate-900"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteDocId(doc.id)}
                              className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {docPreviewModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div>
                  <p className="text-xs font-semibold text-blue-900">
                    {docPreviewModal.category} · {docPreviewModal.version} ·{' '}
                    {docPreviewModal.status || 'Berlaku'}
                    {docPreviewModal.documentNumber ? ` · No. ${docPreviewModal.documentNumber}` : ''}
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900">
                    {docPreviewModal.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDocPreviewModal(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-4 p-6">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-slate-500">Akses</p>
                    <p className="font-semibold text-slate-900">
                      {docPreviewModal.memberOnly ? 'Khusus Anggota' : 'Publik'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Berlaku / Update</p>
                    <p className="font-mono font-semibold text-slate-900">
                      {docPreviewModal.effectiveDate || docPreviewModal.updatedAt}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Ukuran Berkas</p>
                    <p className="font-mono font-semibold text-slate-900">
                      {docPreviewModal.fileSize}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Penyusun</p>
                    <p className="font-semibold text-slate-900">
                      {docPreviewModal.issuer || 'Pengurus SPM'}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">Ringkasan Dokumen</p>
                  <p className="text-sm text-slate-700">{docPreviewModal.summary}</p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-slate-700">
                    Pratinjau Isi / Naskah Pokok
                  </p>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 font-serif text-sm leading-relaxed whitespace-pre-line text-slate-800">
                    {docPreviewModal.contentPreview || docPreviewModal.summary}
                  </div>
                </div>

                {docPreviewModal.attachmentUrl &&
                  safeHrefUrl(docPreviewModal.attachmentUrl) !== '#' && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs">
                      <span className="truncate font-medium text-emerald-900">
                        Lampiran: {docPreviewModal.attachmentName || 'Berkas Dokumen'}
                      </span>
                      {isProtectedDownloadUrl(docPreviewModal.attachmentUrl) ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadProtected(
                              docPreviewModal.attachmentUrl!,
                              docPreviewModal.attachmentName || `${docPreviewModal.title}.pdf`
                            )
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Unduh
                        </button>
                      ) : (
                        <a
                          href={safeHrefUrl(docPreviewModal.attachmentUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={docPreviewModal.attachmentName || undefined}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Unduh / Buka
                        </a>
                      )}
                    </div>
                  )}
              </div>
            </div>
          </div>
        )}
          </>
        )}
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
      setNewsPublishedAt(todayJakartaIso());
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
      setNewsPublishedAt(article.publishedAt || todayJakartaIso());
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

      const today = todayJakartaIso();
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
          uploadedAt: todayJakartaIso(),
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

              {safeImageUrl(newsImageUrl) && (
                <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <img
                    src={safeImageUrl(newsImageUrl)}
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
                        <img src={safeImageUrl(url)} alt={`Galeri ${idx + 1}`} className="h-16 w-full object-cover" />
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
                        {isProtectedDownloadUrl(att.url) ? (
                          <button
                            type="button"
                            onClick={() => handleDownloadProtected(att.url, att.name)}
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                            title="Unduh lampiran"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <a
                            href={safeHrefUrl(att.url)}
                            download={att.name}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                            title="Unduh / Pratinjau"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        )}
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
                        {safeImageUrl(n.imageUrl) && (
                          <img
                            src={safeImageUrl(n.imageUrl)}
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
      if (data.settings?.logoUrl === url) {
        refs.push('Pengaturan Sistem: Logo Organisasi Aktif');
      }
      for (const slide of data.settings?.heroSlides || []) {
        if (slide.imageUrl === url) {
          refs.push('Beranda: Slideshow Foto Utama');
          break;
        }
      }
      for (const n of data.news) {
        if (
          n.imageUrl === url ||
          (n.galleryUrls || []).includes(url) ||
          (n.attachments || []).some((att) => att.url === url)
        ) {
          refs.push(`Berita: ${n.title}`);
        }
      }
      for (const doc of data.documents || []) {
        if (doc.attachmentUrl === url) {
          refs.push(`Dokumen: ${doc.title}`);
        }
      }
      for (const pkb of data.pkbPeriods || []) {
        if (pkb.attachmentUrl === url) {
          refs.push(`Periode PKB: ${pkb.periodLabel}`);
        }
      }
      for (const ann of data.announcements || []) {
        if (ann.attachmentUrl === url) {
          refs.push(`Pengumuman: ${ann.title}`);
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

    const handleAddAssetToHeroSlides = async (asset: MediaAsset) => {
      if (asset.kind !== 'photo') return;
      const current = resolveHeroSettings(data.settings);
      if (current.slides.some((s) => s.imageUrl === asset.url)) {
        setNoticeMsg(`"${asset.name}" sudah aktif di Slideshow Beranda.`);
        setShowHeroEditor(true);
        return;
      }
      if (current.slides.length >= 12) {
        setErrorMsg('Maksimal 12 foto pada Slideshow Beranda. Hapus salah satu slide terlebih dahulu.');
        setShowHeroEditor(true);
        return;
      }
      const nextSlides = [
        ...current.slides,
        {
          id: `hero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          imageUrl: asset.url,
          caption: asset.caption?.trim() || asset.name.replace(/\.[^/.]+$/, ''),
          alt: asset.caption?.trim() || asset.name,
          orderIndex: current.slides.length + 1,
        },
      ];
      await runAction(
        async () => {
          await api.adminUpdateHeroSlides({
            heroSlides: nextSlides,
            heroAutoPlay: current.autoPlay,
            heroIntervalSec: current.intervalSec,
            heroMotionStyle: current.motionStyle,
          });
        },
        `"${asset.name}" berhasil dipasang ke Slideshow Foto Beranda.`,
        'Gagal menambahkan foto ke Slideshow Beranda.'
      );
      setShowHeroEditor(true);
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
              Kelola foto dokumentasi, atur slideshow gambar bergerak di Beranda, pantau referensi konten aktif, serta bersihkan aset tidak terpakai.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => setShowHeroEditor((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                showHeroEditor
                  ? 'border-blue-900 bg-blue-50 text-blue-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Images className="h-3.5 w-3.5" />
              {showHeroEditor ? 'Tutup Editor Beranda' : 'Slideshow Beranda'}
            </button>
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

        {showHeroEditor && (
          <HeroSlideshowEditor
            settings={data.settings}
            mediaAssets={data.mediaAssets}
            onRefresh={onRefresh}
          />
        )}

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
                      {asset.kind === 'photo' && !imgFailed && safeImageUrl(asset.url) ? (
                        <img
                          src={safeImageUrl(asset.url)}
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
                          {isProtectedDownloadUrl(asset.url) ? (
                            <button
                              type="button"
                              onClick={() => handleDownloadProtected(asset.url, asset.name)}
                              title="Unduh berkas"
                              className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          ) : (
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
                          )}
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
                          {asset.kind === 'photo' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAddAssetToHeroSlides(asset)}
                              className="rounded border border-blue-200 bg-blue-50/70 px-2 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-100 whitespace-nowrap disabled:opacity-50"
                            >
                              Pasang di Beranda
                            </button>
                          )}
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
                          {asset.kind === 'photo' && !imgFailed && safeImageUrl(asset.url) ? (
                            <img
                              src={safeImageUrl(asset.url)}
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
                          {isProtectedDownloadUrl(asset.url) ? (
                            <button
                              type="button"
                              onClick={() => handleDownloadProtected(asset.url, asset.name)}
                              title="Unduh"
                              className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          ) : (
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
                          )}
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
                {previewMediaAsset.kind === 'photo' && safeImageUrl(previewMediaAsset.url) ? (
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                    <img
                      src={safeImageUrl(previewMediaAsset.url)}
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
                  {isProtectedDownloadUrl(previewMediaAsset.url) ? (
                    <button
                      type="button"
                      onClick={() => handleDownloadProtected(previewMediaAsset.url, previewMediaAsset.name)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-900 hover:text-white transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Unduh Berkas
                    </button>
                  ) : (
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
                  )}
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
  const buildSuggestedAnnLetterNo = () => {
    const parts = getJakartaNowParts();
    const year = parts.year;
    const month = String(parts.month).padStart(2, '0');
    const existing = new Set(
      data.announcements.map((a) => (a.letterNumber || '').toUpperCase()).filter(Boolean)
    );
    let seq = 1;
    let candidate = `ED-SPM/${year}/${month}/${String(seq).padStart(3, '0')}`;
    while (existing.has(candidate.toUpperCase())) {
      seq += 1;
      candidate = `ED-SPM/${year}/${month}/${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  };

  const resetAnnForm = () => {
    setEditingAnnId(null);
    setAnnTitle('');
    setAnnContent('');
    setAnnPriority('penting');
    setAnnCategory('Umum');
    setAnnLetterNumber('');
    setAnnTargetAudience('Seluruh Anggota & Karyawan');
    setAnnIssuerName('Pengurus Inti SPM Farmasi');
    setAnnValidUntil('');
    setAnnSummary('');
    setAnnAttachmentLabel('');
    setAnnAttachmentUrl('');
    setAnnActive(true);
    setAnnNotifyOnUpdate(false);
  };

  const startEditAnn = (a: (typeof data.announcements)[number]) => {
    setEditingAnnId(a.id);
    setAnnTitle(a.title);
    setAnnContent(a.content);
    setAnnPriority(a.priority);
    setAnnCategory(a.category || 'Umum');
    setAnnLetterNumber(a.letterNumber || '');
    setAnnTargetAudience(a.targetAudience || 'Seluruh Anggota & Karyawan');
    setAnnIssuerName(a.issuerName || 'Pengurus Inti SPM Farmasi');
    setAnnValidUntil(a.validUntil || '');
    setAnnSummary(a.summary || '');
    setAnnAttachmentLabel(a.attachmentLabel || '');
    setAnnAttachmentUrl(a.attachmentUrl || '');
    setAnnActive(a.active);
    setAnnNotifyOnUpdate(false);
  };

  const handleSubmitAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const basePayload = {
      title: annTitle.trim(),
      content: annContent.trim(),
      priority: annPriority,
      category: annCategory,
      letterNumber: annLetterNumber.trim() || undefined,
      targetAudience: annTargetAudience.trim() || undefined,
      issuerName: annIssuerName.trim() || undefined,
      validUntil: annValidUntil.trim() || undefined,
      summary: annSummary.trim() || undefined,
      attachmentLabel: annAttachmentLabel.trim() || undefined,
      attachmentUrl: annAttachmentUrl.trim() || undefined,
    };

    if (editingAnnId) {
      await runAction(
        async () => {
          await api.adminUpdateAnnouncement(editingAnnId, {
            ...basePayload,
            active: annActive,
            notifyMembers: annNotifyOnUpdate,
          });
          resetAnnForm();
        },
        'Pengumuman resmi berhasil diperbarui.',
        'Gagal memperbarui pengumuman.'
      );
    } else {
      await runAction(
        async () => {
          await api.adminCreateAnnouncement(basePayload);
          resetAnnForm();
        },
        'Pengumuman resmi berhasil diterbitkan & notifikasi dikirim ke seluruh anggota.',
        'Gagal menerbitkan pengumuman.'
      );
    }
  };

  const filteredAnnouncements = data.announcements.filter((a) => {
    if (annStatusFilter === 'active' && !a.active) return false;
    if (annStatusFilter === 'archived' && a.active) return false;
    if (annPriorityFilter !== 'all' && a.priority !== annPriorityFilter) return false;
    if (annSearch.trim()) {
      const q = annSearch.trim().toLowerCase();
      const hit =
        a.title.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q) ||
        (a.letterNumber || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q) ||
        (a.targetAudience || '').toLowerCase().includes(q) ||
        (a.issuerName || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Manajemen Pengumuman Resmi</h1>
        <p className="text-sm text-slate-500">
          Kelola surat edaran, kategori pengumuman, masa berlaku, sasaran penerima, lampiran, dan notifikasi portal anggota.
        </p>
      </div>
      {feedbackBanner}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form onSubmit={handleSubmitAnnouncement} className="lg:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingAnnId ? 'Ubah Pengumuman Resmi' : 'Buat Pengumuman Baru'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {editingAnnId
                  ? 'Perbarui isi, nomor edaran, sasaran penerima, atau masa berlaku.'
                  : 'Lengkapi nomor edaran, kategori, target penerima, ringkasan, dan lampiran.'}
              </p>
            </div>
            {editingAnnId && (
              <button
                type="button"
                onClick={resetAnnForm}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                Batal
              </button>
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Identitas &amp; Klasifikasi Edaran
            </p>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Judul Pengumuman <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Contoh: Pemberitahuan Penyesuaian Jadwal Shift & Tunjangan"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori Pengumuman</label>
                <select
                  value={annCategory}
                  onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                >
                  {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tingkat Prioritas</label>
                <select
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'penting' | 'reguler')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="penting">Penting (Banner Beranda)</option>
                  <option value="reguler">Reguler</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between gap-1">
                  <label className="text-xs font-semibold text-slate-700">Nomor Surat / Edaran</label>
                  <button
                    type="button"
                    onClick={() => setAnnLetterNumber(buildSuggestedAnnLetterNo())}
                    className="text-[10px] font-semibold text-blue-900 hover:underline"
                  >
                    Otomatis
                  </button>
                </div>
                <input
                  type="text"
                  value={annLetterNumber}
                  onChange={(e) => setAnnLetterNumber(e.target.value)}
                  placeholder={buildSuggestedAnnLetterNo()}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Berlaku Hingga (Opsional)
                </label>
                <input
                  type="date"
                  value={annValidUntil}
                  onChange={(e) => setAnnValidUntil(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              2. Sasaran Penerima &amp; Penerbit
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Sasaran Penerima</label>
                {(() => {
                  const standardAudienceOptions = [
                    'Seluruh Anggota & Karyawan',
                    'Pengurus & Koordinator Unit',
                    'Anggota Aktif & Tim Advokasi',
                    ...data.departments.filter((d) => d.active).map((d) => `Unit ${d.name}`),
                  ];
                  const hasCustomAudience = Boolean(
                    annTargetAudience && !standardAudienceOptions.includes(annTargetAudience)
                  );
                  return (
                    <select
                      value={annTargetAudience || 'Seluruh Anggota & Karyawan'}
                      onChange={(e) => setAnnTargetAudience(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                    >
                      <option value="Seluruh Anggota & Karyawan">Seluruh Anggota &amp; Karyawan</option>
                      <option value="Pengurus & Koordinator Unit">Pengurus &amp; Koordinator Unit</option>
                      <option value="Anggota Aktif & Tim Advokasi">Anggota Aktif &amp; Tim Advokasi</option>
                      {data.departments
                        .filter((d) => d.active)
                        .map((d) => (
                          <option key={d.id} value={`Unit ${d.name}`}>
                            Unit {d.name}
                          </option>
                        ))}
                      {hasCustomAudience && (
                        <option value={annTargetAudience}>{annTargetAudience}</option>
                      )}
                    </select>
                  );
                })()}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Diterbitkan Oleh</label>
                <input
                  type="text"
                  value={annIssuerName}
                  onChange={(e) => setAnnIssuerName(e.target.value)}
                  placeholder="Ketua & Sekretaris Umum SPM"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            {editingAnnId && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={annActive}
                    onChange={(e) => setAnnActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Tampilkan Aktif di Beranda &amp; Portal
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={annNotifyOnUpdate}
                    onChange={(e) => setAnnNotifyOnUpdate(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Kirim Notifikasi Pembaruan
                </label>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              3. Isi Pengumuman &amp; Tautan Lampiran
            </p>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ringkasan Singkat Notifikasi (Opsional)
              </label>
              <input
                type="text"
                value={annSummary}
                onChange={(e) => setAnnSummary(e.target.value)}
                placeholder="Ringkasan 1 kalimat untuk pratinjau banner & notifikasi anggota..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Isi Lengkap Pengumuman <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-[10px] text-slate-400">{annContent.length} karakter</span>
              </div>
              <textarea
                rows={4}
                required
                value={annContent}
                onChange={(e) => setAnnContent(e.target.value)}
                placeholder="Tuliskan pokok surat edaran, ketentuan, dan imbauan resmi kepada anggota..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Label Lampiran (Opsional)
                </label>
                <input
                  type="text"
                  value={annAttachmentLabel}
                  onChange={(e) => setAnnAttachmentLabel(e.target.value)}
                  placeholder="Unduh Surat Edaran PDF"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tautan Dokumen (Opsional)
                </label>
                <input
                  type="text"
                  value={annAttachmentUrl}
                  onChange={(e) => setAnnAttachmentUrl(e.target.value)}
                  placeholder="https://... atau /dokumen/..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-blue-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
          >
            {busy
              ? 'Menyimpan...'
              : editingAnnId
                ? 'Simpan Perubahan Pengumuman'
                : 'Terbitkan Pengumuman & Kirim Notifikasi'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-12 sm:items-center">
            <div className="relative sm:col-span-5">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={annSearch}
                onChange={(e) => setAnnSearch(e.target.value)}
                placeholder="Cari nomor surat, judul, atau isi..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <select
              value={annPriorityFilter}
              onChange={(e) => setAnnPriorityFilter(e.target.value as 'all' | 'penting' | 'reguler')}
              className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
            >
              <option value="all">Semua Prioritas</option>
              <option value="penting">Penting</option>
              <option value="reguler">Reguler</option>
            </select>
            <select
              value={annStatusFilter}
              onChange={(e) => setAnnStatusFilter(e.target.value as 'all' | 'active' | 'archived')}
              className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
            >
              <option value="all">Semua Status ({data.announcements.length})</option>
              <option value="active">Aktif</option>
              <option value="archived">Diarsipkan</option>
            </select>
          </div>

          {filteredAnnouncements.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Tidak ada pengumuman yang sesuai dengan filter.
            </div>
          ) : (
            filteredAnnouncements.map((a) => {
              const safeAttHref = a.attachmentUrl ? safeHrefUrl(a.attachmentUrl) : '';
              return (
                <div
                  key={a.id}
                  className={`flex items-start justify-between gap-4 rounded-xl border bg-white p-5 ${
                    editingAnnId === a.id ? 'border-blue-900 ring-1 ring-blue-900/15' : 'border-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span
                        className={`rounded border px-2 py-0.5 uppercase ${
                          a.priority === 'penting'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-blue-200 bg-blue-50 text-blue-900'
                        }`}
                      >
                        {a.priority}
                      </span>
                      {a.category && (
                        <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700">
                          {a.category}
                        </span>
                      )}
                      {a.letterNumber && (
                        <span className="font-mono text-blue-900">{a.letterNumber}</span>
                      )}
                      <span className="font-mono text-slate-400">· {a.publishedAt}</span>
                      <span
                        className={`rounded border px-2 py-0.5 ${
                          a.active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {a.active ? 'Aktif' : 'Diarsipkan'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-slate-900">{a.title}</h3>
                    {a.summary && <p className="mt-1 text-xs font-medium text-slate-700">{a.summary}</p>}
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{a.content}</p>
                    {(a.targetAudience || a.issuerName || a.validUntil || safeAttHref) && (
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        {a.targetAudience && <span>Sasaran: {a.targetAudience}</span>}
                        {a.issuerName && <span>Penerbit: {a.issuerName}</span>}
                        {a.validUntil && <span>Berlaku s.d. {a.validUntil}</span>}
                        {safeAttHref &&
                          (isProtectedDownloadUrl(a.attachmentUrl) ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadProtected(
                                  a.attachmentUrl!,
                                  a.attachmentLabel || `${a.title}.pdf`
                                )
                              }
                              className="inline-flex items-center gap-1 font-semibold text-blue-900 hover:underline"
                            >
                              <Paperclip className="h-3 w-3" />
                              {a.attachmentLabel || 'Unduh Lampiran'}
                            </button>
                          ) : (
                            <a
                              href={safeAttHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-blue-900 hover:underline"
                            >
                              <Paperclip className="h-3 w-3" />
                              {a.attachmentLabel || 'Lihat Lampiran'}
                            </a>
                          ))}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditAnn(a)}
                      title="Ubah Pengumuman"
                      className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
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
                      className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {a.active ? 'Arsipkan' : 'Aktifkan'}
                    </button>
                    {confirmDeleteAnnId === a.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              async () => {
                                await api.adminDeleteAnnouncement(a.id);
                                setConfirmDeleteAnnId(null);
                                if (editingAnnId === a.id) resetAnnForm();
                              },
                              `Pengumuman "${a.title}" berhasil dihapus.`,
                              'Gagal menghapus pengumuman.'
                            )
                          }
                          className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Yakin
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAnnId(null)}
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAnnId(a.id)}
                        title="Hapus Pengumuman"
                        className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
