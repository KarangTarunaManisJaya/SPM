import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  BookOpen,
  Shield,
  Clock,
  FileCheck,
  X,
  Paperclip,
  Download,
  MapPin,
  Building2,
  FileText,
  Star,
  Images,
  ExternalLink,
  GitCompareArrows,
  Lock,
  Sparkles,
  Wallet,
  CalendarDays,
  ArrowRight,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  NewsArticle,
  NewsCategory,
  PkbClause,
  PkbClauseTopic,
  PkbDocumentPage,
  PkbPeriod,
  PublicUser,
} from '../../types/spm';
import { assetUrl, safeHrefUrl, safeImageUrl } from '../../lib/assetUrl';
import { api, isProtectedDownloadUrl } from '../../lib/api';

const GUEST_PKB_MAX_PAGES = 4;
const PKB_2026_PDF_URL = '/api/portal/pkb-periods/pkb-2026-2028/download';
const PKB_2026_PDF_NAME = 'PKB-2026-2028-PT-Nulab-Pharmaceutical-Indonesia.pdf';
const PKB_2024_PDF_URL = '/api/portal/pkb-periods/pkb-2024-2026/download';
const PKB_2024_PDF_NAME = 'PKB-2024-2026-PT-Nulab-Pharmaceutical-Indonesia.pdf';

interface NewsAndLaborPageProps {
  mode: 'berita' | 'ketenagakerjaan';
  news: NewsArticle[];
  pkbPeriods?: PkbPeriod[];
  currentUser?: PublicUser | null;
  selectedArticle: NewsArticle | null;
  onSelectArticle: (article: NewsArticle | null) => void;
  onSwitchMode: (mode: 'berita' | 'ketenagakerjaan') => void;
  onOpenAuth?: () => void;
  onOpenPortal?: () => void;
}

const NEWS_CATEGORIES: ('Semua' | NewsCategory)[] = [
  'Semua',
  'Berita Organisasi',
  'Informasi Ketenagakerjaan',
  'Peraturan Perusahaan',
  'Informasi Perundingan',
  'Hasil Rapat',
  'Informasi Kebijakan Perusahaan',
  'Artikel Edukasi Pekerja',
  'Dokumentasi Kegiatan',
];

const PKB_TOPICS: ('Semua Topik' | PkbClauseTopic)[] = [
  'Semua Topik',
  'Upah & Lembur',
  'Kesejahteraan & Shift',
  'K3 & CPOB',
  'Cuti & Hak Normatif',
  'Bipartit & Advokasi',
];

function renderTopicIcon(topic: PkbClauseTopic) {
  if (topic === 'Upah & Lembur') return <Clock className="h-4 w-4 text-blue-900" />;
  if (topic === 'K3 & CPOB') return <Shield className="h-4 w-4 text-emerald-700" />;
  if (topic === 'Cuti & Hak Normatif') return <BookOpen className="h-4 w-4 text-blue-900" />;
  if (topic === 'Kesejahteraan & Shift') return <Wallet className="h-4 w-4 text-amber-700" />;
  return <FileCheck className="h-4 w-4 text-blue-900" />;
}

function formatStatusTone(status: PkbPeriod['status']) {
  if (status === 'Berlaku') {
    return {
      text: 'text-emerald-800',
      border: 'border-emerald-200',
      bg: 'bg-emerald-50/80',
      label: 'Berlaku Saat Ini',
    };
  }
  if (status === 'Draf Perundingan') {
    return {
      text: 'text-amber-800',
      border: 'border-amber-200',
      bg: 'bg-amber-50/80',
      label: 'Draf Perundingan',
    };
  }
  return {
    text: 'text-slate-600',
    border: 'border-slate-200',
    bg: 'bg-slate-50',
    label: 'Arsip Periode Sebelumnya',
  };
}

export const NewsAndLaborPage: React.FC<NewsAndLaborPageProps> = ({
  mode,
  news,
  pkbPeriods,
  currentUser,
  selectedArticle,
  onSelectArticle,
  onSwitchMode,
  onOpenAuth,
  onOpenPortal,
}) => {
  const prefersReducedMotion = useReducedMotion();

  // News state
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | NewsCategory>('Semua');
  const [search, setSearch] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [attachmentBusyId, setAttachmentBusyId] = useState<string | null>(null);

  // PKB & Labor Info state
  const isGuestViewer = !currentUser;

  const sortedPeriods = useMemo(() => {
    const source = pkbPeriods && pkbPeriods.length > 0 ? pkbPeriods : [];
    return [...source].sort((a, b) => b.startYear - a.startYear || a.orderIndex - b.orderIndex);
  }, [pkbPeriods]);

  const defaultActivePeriod = useMemo(() => {
    return sortedPeriods.find((p) => p.status === 'Berlaku') || sortedPeriods[0];
  }, [sortedPeriods]);

  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(() => defaultActivePeriod?.id || '');
  const [laborSearch, setLaborSearch] = useState('');
  const [selectedTopic, setSelectedTopic] = useState<'Semua Topik' | PkbClauseTopic>('Semua Topik');
  const [onlyChangedClauses, setOnlyChangedClauses] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');
  const [periodContentView, setPeriodContentView] = useState<'pages' | 'clauses'>('pages');
  const [pageDisplayMode, setPageDisplayMode] = useState<'all' | 'single'>('all');
  const [focusedPageNumber, setFocusedPageNumber] = useState<number>(1);

  useEffect(() => {
    if (sortedPeriods.length === 0) return;
    if (!selectedPeriodId || !sortedPeriods.some((p) => p.id === selectedPeriodId)) {
      setSelectedPeriodId(defaultActivePeriod?.id || sortedPeriods[0].id);
    }
    if (!compareRightId || !sortedPeriods.some((p) => p.id === compareRightId)) {
      setCompareRightId(defaultActivePeriod?.id || sortedPeriods[0].id);
    }
    if (!compareLeftId || !sortedPeriods.some((p) => p.id === compareLeftId)) {
      const archiveFallback =
        sortedPeriods.find((p) => p.id !== (defaultActivePeriod?.id || sortedPeriods[0].id)) ||
        sortedPeriods[sortedPeriods.length - 1];
      setCompareLeftId(archiveFallback.id);
    }
  }, [sortedPeriods, selectedPeriodId, compareLeftId, compareRightId, defaultActivePeriod]);

  const activePeriod = useMemo(
    () => sortedPeriods.find((p) => p.id === selectedPeriodId) || sortedPeriods[0],
    [sortedPeriods, selectedPeriodId]
  );

  const activePeriodPages: PkbDocumentPage[] = useMemo(() => {
    if (!activePeriod || !Array.isArray(activePeriod.pages) || activePeriod.pages.length === 0) {
      return [];
    }
    const sorted = [...activePeriod.pages].sort((a, b) => a.pageNumber - b.pageNumber);
    if (isGuestViewer) {
      return sorted
        .filter((pg, idx) => (pg.pageNumber ?? idx + 1) <= GUEST_PKB_MAX_PAGES)
        .slice(0, GUEST_PKB_MAX_PAGES);
    }
    return sorted;
  }, [activePeriod, isGuestViewer]);

  const trueTotalPages = useMemo(() => {
    if (!activePeriod) return 0;
    return Math.max(activePeriod.totalPages || 0, activePeriodPages.length);
  }, [activePeriod, activePeriodPages.length]);

  const hasLockedPagesForGuest = Boolean(
    isGuestViewer && trueTotalPages > activePeriodPages.length
  );

  const lockedPageNumbers = useMemo(() => {
    if (!hasLockedPagesForGuest) return [];
    const start = activePeriodPages.length + 1;
    const count = Math.max(0, trueTotalPages - activePeriodPages.length);
    return Array.from({ length: count }, (_, idx) => start + idx);
  }, [hasLockedPagesForGuest, activePeriodPages.length, trueTotalPages]);

  useEffect(() => {
    if (activePeriodPages.length > 0) {
      setPeriodContentView('pages');
      setFocusedPageNumber(activePeriodPages[0].pageNumber);
    } else {
      setPeriodContentView('clauses');
    }
  }, [activePeriod?.id]);

  useEffect(() => {
    if (activePeriodPages.length === 0) return;
    setFocusedPageNumber((prev) =>
      activePeriodPages.some((p) => p.pageNumber === prev)
        ? prev
        : activePeriodPages[0].pageNumber
    );
  }, [activePeriodPages]);

  const laborQuery = laborSearch.trim().toLowerCase();

  const filteredPages = useMemo(() => {
    if (activePeriodPages.length === 0) return [];
    if (!laborQuery) return activePeriodPages;
    return activePeriodPages.filter((pg) => {
      return (
        String(pg.pageNumber).includes(laborQuery) ||
        (pg.bookPageRange || '').toLowerCase().includes(laborQuery) ||
        (pg.sectionLabel || '').toLowerCase().includes(laborQuery) ||
        pg.title.toLowerCase().includes(laborQuery) ||
        pg.content.toLowerCase().includes(laborQuery)
      );
    });
  }, [activePeriodPages, laborQuery]);

  const filteredClauses = useMemo(() => {
    if (!activePeriod) return [];
    return activePeriod.clauses.filter((clause) => {
      if (selectedTopic !== 'Semua Topik' && clause.topic !== selectedTopic) return false;
      if (onlyChangedClauses && clause.changeType === 'Tetap') return false;
      if (!laborQuery) return true;
      return (
        clause.code.toLowerCase().includes(laborQuery) ||
        clause.topic.toLowerCase().includes(laborQuery) ||
        clause.title.toLowerCase().includes(laborQuery) ||
        clause.summary.toLowerCase().includes(laborQuery) ||
        (clause.changeNote || '').toLowerCase().includes(laborQuery) ||
        clause.points.some((pt) => pt.toLowerCase().includes(laborQuery))
      );
    });
  }, [activePeriod, selectedTopic, onlyChangedClauses, laborQuery]);

  const comparisonLeft = useMemo(
    () => sortedPeriods.find((p) => p.id === compareLeftId) || sortedPeriods[sortedPeriods.length - 1],
    [sortedPeriods, compareLeftId]
  );
  const comparisonRight = useMemo(
    () => sortedPeriods.find((p) => p.id === compareRightId) || sortedPeriods[0],
    [sortedPeriods, compareRightId]
  );

  const comparisonRows = useMemo(() => {
    if (!comparisonLeft || !comparisonRight) return [];
    const rows: Array<{
      key: string;
      topic: PkbClauseTopic;
      code: string;
      leftClause?: PkbClause;
      rightClause?: PkbClause;
    }> = [];

    const matchedLeftIds = new Set<string>();
    for (const right of comparisonRight.clauses) {
      const byCode = comparisonLeft.clauses.find(
        (l) => !matchedLeftIds.has(l.id) && l.code.toLowerCase() === right.code.toLowerCase()
      );
      const byTopic =
        byCode ||
        comparisonLeft.clauses.find(
          (l) => !matchedLeftIds.has(l.id) && l.topic === right.topic
        );
      if (byTopic) matchedLeftIds.add(byTopic.id);
      rows.push({
        key: `cmp-${right.id}`,
        topic: right.topic,
        code: right.code,
        leftClause: byTopic,
        rightClause: right,
      });
    }

    for (const left of comparisonLeft.clauses) {
      if (matchedLeftIds.has(left.id)) continue;
      rows.push({
        key: `cmp-left-${left.id}`,
        topic: left.topic,
        code: left.code,
        leftClause: left,
        rightClause: undefined,
      });
    }

    return rows.filter((row) => {
      if (selectedTopic !== 'Semua Topik' && row.topic !== selectedTopic) return false;
      if (onlyChangedClauses && row.rightClause?.changeType === 'Tetap' && row.leftClause) {
        return false;
      }
      if (!laborQuery) return true;
      const haystack = [
        row.code,
        row.topic,
        row.leftClause?.title || '',
        row.leftClause?.summary || '',
        row.rightClause?.title || '',
        row.rightClause?.summary || '',
        row.rightClause?.changeNote || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(laborQuery);
    });
  }, [comparisonLeft, comparisonRight, selectedTopic, onlyChangedClauses, laborQuery]);

  const query = search.trim().toLowerCase();
  const filteredNews = news.filter((item) => {
    const matchCat = selectedCategory === 'Semua' || item.category === selectedCategory;
    if (!query) return matchCat;
    const matchSearch =
      item.title.toLowerCase().includes(query) ||
      item.summary.toLowerCase().includes(query) ||
      item.author.toLowerCase().includes(query) ||
      (item.location || '').toLowerCase().includes(query) ||
      (item.departmentScope || '').toLowerCase().includes(query) ||
      (item.sourceName || '').toLowerCase().includes(query) ||
      (item.tags || []).some((tag) => tag.toLowerCase().includes(query));
    return matchCat && matchSearch;
  });

  const handleCloseModal = () => {
    setLightboxImage(null);
    onSelectArticle(null);
  };

  const resetLaborFilters = () => {
    setLaborSearch('');
    setSelectedTopic('Semua Topik');
    setOnlyChangedClauses(false);
  };

  const hasLaborFilters =
    Boolean(laborSearch.trim()) || selectedTopic !== 'Semua Topik' || onlyChangedClauses;

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-6 py-12">
      {/* Header + Sub-Mode Switcher */}
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-blue-900">Pusat Informasi &amp; Edukasi Pekerja</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
            {mode === 'berita' ? 'Berita dan Informasi Organisasi' : 'Informasi Ketenagakerjaan & PKB'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            {mode === 'berita'
              ? 'Publikasi resmi berita organisasi, hasil perundingan bipartit, peraturan perusahaan, dan dokumentasi kegiatan pekerja.'
              : 'Referensi terstruktur Perjanjian Kerja Bersama (PKB) lintas periode 2024–2026, 2026–2028, dan periode berikutnya mencakup hak normatif, lembur, K3 CPOB, serta prosedur advokasi.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => onSwitchMode('berita')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'berita' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Berita &amp; Artikel
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('ketenagakerjaan')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'ketenagakerjaan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Info Ketenagakerjaan
          </button>
        </div>
      </div>

      {mode === 'berita' ? (
        <>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {NEWS_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedCategory === cat
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari berita, penulis, atau topik..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {filteredNews.map((item) => {
              const attachmentCount = item.attachments?.length || 0;
              const galleryCount = item.galleryUrls?.length || 0;

              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
                >
                  <div>
                    {item.imageUrl && (
                      <div className="aspect-4/3 w-full overflow-hidden border-b border-slate-100 bg-slate-100">
                        <img
                          src={assetUrl(item.imageUrl)}
                          alt={item.imageCaption || item.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-6">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-blue-900">{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.publishedAt}</span>
                        {item.featured && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            <Star className="h-3 w-3" />
                            Sorotan
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 text-lg font-bold leading-snug text-slate-900">
                        {item.title}
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 line-clamp-3">
                        {item.summary}
                      </p>

                      {(item.location || item.departmentScope || galleryCount > 0 || attachmentCount > 0) && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          {item.location && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              {item.location}
                            </span>
                          )}
                          {item.departmentScope && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5">
                              <Building2 className="h-3 w-3 text-slate-400" />
                              {item.departmentScope}
                            </span>
                          )}
                          {galleryCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                              <Images className="h-3 w-3 text-blue-900" />
                              {galleryCount} Foto
                            </span>
                          )}
                          {attachmentCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-900">
                              <Paperclip className="h-3 w-3" />
                              {attachmentCount} Dokumen
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3.5 text-xs text-slate-500">
                    <span className="truncate pr-2">{item.author} · {item.readTime}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxImage(null);
                        onSelectArticle(item);
                      }}
                      className="shrink-0 font-semibold text-blue-900 hover:underline"
                    >
                      Baca Selengkapnya
                    </button>
                  </div>
                </article>
              );
            })}

            {filteredNews.length === 0 && (
              <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                Belum ada artikel pada kategori atau kata kunci pencarian tersebut.
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-8">
          {/* Bar Pemilih Periode PKB & Mode Bandingkan */}
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <CalendarDays className="h-3.5 w-3.5 text-blue-900" />
                <span>Pilih Periode Perjanjian Kerja Bersama (PKB)</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {sortedPeriods.length} Periode Tersedia
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {sortedPeriods.map((period) => {
                  const isActive = !compareMode && activePeriod?.id === period.id;
                  return (
                    <button
                      key={period.id}
                      type="button"
                      onClick={() => {
                        setCompareMode(false);
                        setSelectedPeriodId(period.id);
                      }}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'border-blue-900 bg-blue-900 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      <span className="font-mono tabular-nums">{period.periodLabel}</span>
                      <span aria-hidden="true" className={isActive ? 'text-blue-200' : 'text-slate-300'}>
                        ·
                      </span>
                      <span
                        className={
                          isActive
                            ? 'text-blue-100'
                            : period.status === 'Berlaku'
                              ? 'text-emerald-700'
                              : period.status === 'Draf Perundingan'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                        }
                      >
                        {period.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {sortedPeriods.length >= 2 && (
              <div className="flex items-center gap-2 self-start lg:self-center">
                <button
                  type="button"
                  onClick={() => setCompareMode((prev) => !prev)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    compareMode
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  {compareMode ? 'Kembali ke Tampilan Periode' : 'Bandingkan Antar Periode'}
                </button>
              </div>
            )}
          </div>

          {/* Search & Topic Filters */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {PKB_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => {
                    setSelectedTopic(topic);
                    if (topic !== 'Semua Topik') {
                      setPeriodContentView('clauses');
                    }
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedTopic === topic
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {topic}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setOnlyChangedClauses((prev) => {
                    const next = !prev;
                    if (next) setPeriodContentView('clauses');
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  onlyChangedClauses
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Hanya Pembaruan / Baru
              </button>
            </div>

            <div className="flex items-center gap-2 w-full lg:w-80 shrink-0">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={laborSearch}
                  onChange={(e) => setLaborSearch(e.target.value)}
                  placeholder="Cari pasal, lembur, shift, K3, cuti..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              {hasLaborFilters && (
                <button
                  type="button"
                  onClick={resetLaborFilters}
                  title="Atur ulang filter"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {compareMode && comparisonLeft && comparisonRight ? (
              <motion.div
                key={`pkb-compare-${comparisonLeft.id}-${comparisonRight.id}`}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                {/* Selector Bar for Comparison */}
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Periode Pembanding (Lama / Sebelumnya)
                    </label>
                    <select
                      value={comparisonLeft.id}
                      onChange={(e) => setCompareLeftId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-900 focus:outline-hidden"
                    >
                      {sortedPeriods.map((p) => (
                        <option key={p.id} value={p.id}>
                          PKB {p.periodLabel} · {p.status}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Periode Pembanding (Baru / Berlaku)
                    </label>
                    <select
                      value={comparisonRight.id}
                      onChange={(e) => setCompareRightId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-900 focus:outline-hidden"
                    >
                      {sortedPeriods.map((p) => (
                        <option key={p.id} value={p.id}>
                          PKB {p.periodLabel} · {p.status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Comparison Matrix */}
                {comparisonRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                    Tidak ada pasal yang cocok dengan filter perbandingan saat ini.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {comparisonRows.map((row) => (
                      <div
                        key={row.key}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-6 py-3.5 text-xs">
                          <div className="flex items-center gap-2 font-semibold text-slate-800">
                            {renderTopicIcon(row.topic)}
                            <span>{row.topic}</span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-mono text-blue-900">{row.code}</span>
                          </div>
                          {row.rightClause && (
                            <span
                              className={`font-semibold ${
                                row.rightClause.changeType === 'Baru'
                                  ? 'text-blue-900'
                                  : row.rightClause.changeType === 'Diperbarui'
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              Status di {comparisonRight.periodLabel}: {row.rightClause.changeType}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                          {/* Left Period Column */}
                          <div className="p-6">
                            <p className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                              PKB {comparisonLeft.periodLabel} · {comparisonLeft.status}
                            </p>
                            {row.leftClause ? (
                              <>
                                <h3 className="mt-1.5 text-base font-bold text-slate-900">
                                  {row.leftClause.title}
                                </h3>
                                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                                  {row.leftClause.summary}
                                </p>
                                {row.leftClause.points.length > 0 && (
                                  <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                                    {row.leftClause.points.map((pt, idx) => (
                                      <li key={idx}>· {pt}</li>
                                    ))}
                                  </ul>
                                )}
                              </>
                            ) : (
                              <p className="mt-3 text-xs italic text-slate-400">
                                Ketentuan belum tercantum sebagai pasal terpisah pada periode {comparisonLeft.periodLabel}.
                              </p>
                            )}
                          </div>

                          {/* Right Period Column */}
                          <div className="p-6 bg-slate-50/30">
                            <p className="font-mono text-[11px] font-semibold text-blue-900 tabular-nums">
                              PKB {comparisonRight.periodLabel} · {comparisonRight.status}
                            </p>
                            {row.rightClause ? (
                              <>
                                <h3 className="mt-1.5 text-base font-bold text-slate-900">
                                  {row.rightClause.title}
                                </h3>
                                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                                  {row.rightClause.summary}
                                </p>
                                {row.rightClause.changeNote && (
                                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
                                    <span className="font-semibold">Ringkasan Pembaruan: </span>
                                    {row.rightClause.changeNote}
                                  </div>
                                )}
                                {row.rightClause.points.length > 0 && (
                                  <ul className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-3 text-xs leading-relaxed text-slate-700">
                                    {row.rightClause.points.map((pt, idx) => (
                                      <li key={idx}>· {pt}</li>
                                    ))}
                                  </ul>
                                )}
                              </>
                            ) : (
                              <p className="mt-3 text-xs italic text-slate-400">
                                Tidak tercantum lagi pada periode {comparisonRight.periodLabel}.
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            ) : activePeriod ? (
              <motion.div
                key={`pkb-period-${activePeriod.id}`}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-8"
              >
                {/* Period Overview Card */}
                {(() => {
                  const tone = formatStatusTone(activePeriod.status);
                  const isPkb2026 =
                    activePeriod.id === 'pkb-2026-2028' || activePeriod.startYear === 2026;
                  const isPkb2024 =
                    activePeriod.id === 'pkb-2024-2026' || activePeriod.startYear === 2024;
                  const requiresMemberLogin = Boolean(
                    activePeriod.memberOnlyDocument || isPkb2026 || isPkb2024
                  );
                  const isLockedForGuest = requiresMemberLogin && !currentUser;
                  const fallbackPdfUrl = isPkb2026
                    ? PKB_2026_PDF_URL
                    : isPkb2024
                      ? PKB_2024_PDF_URL
                      : undefined;
                  const resolvedDocUrl = isLockedForGuest
                    ? undefined
                    : activePeriod.attachmentUrl || fallbackPdfUrl;
                  const safeDocUrl = resolvedDocUrl ? safeHrefUrl(resolvedDocUrl) : '#';
                  const hasDownloadableDoc = !isLockedForGuest && safeDocUrl !== '#';
                  const isExternalDoc = Boolean(
                    resolvedDocUrl && /^https?:\/\//i.test(resolvedDocUrl)
                  );
                  const isPdfDoc = Boolean(
                    resolvedDocUrl?.toLowerCase().includes('.pdf') ||
                      activePeriod.attachmentName?.toLowerCase().endsWith('.pdf')
                  );
                  const downloadFilename =
                    activePeriod.attachmentName ||
                    (isPkb2026
                      ? PKB_2026_PDF_NAME
                      : isPkb2024
                        ? PKB_2024_PDF_NAME
                        : `PKB-${activePeriod.periodLabel.replace(/[^a-zA-Z0-9-]/g, '-')}.${isPdfDoc ? 'pdf' : 'txt'}`);

                  const isProtectedDoc = Boolean(
                    resolvedDocUrl && isProtectedDownloadUrl(resolvedDocUrl)
                  );
                  const handleDownloadPeriodDoc = async () => {
                    if (isLockedForGuest) {
                      onOpenAuth?.();
                      return;
                    }
                    if (!hasDownloadableDoc || !resolvedDocUrl) return;
                    setDownloadError('');
                    if (isProtectedDoc) {
                      setDownloadBusy(true);
                      try {
                        await api.downloadProtectedFile(resolvedDocUrl, downloadFilename);
                      } catch (err) {
                        setDownloadError(
                          err instanceof Error ? err.message : 'Gagal mengunduh dokumen PKB.'
                        );
                      } finally {
                        setDownloadBusy(false);
                      }
                      return;
                    }
                    const link = document.createElement('a');
                    link.href = safeDocUrl;
                    link.download = downloadFilename;
                    if (isExternalDoc) {
                      link.target = '_blank';
                      link.rel = 'noopener noreferrer';
                    }
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                  };

                  return (
                    <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
                      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
                        <div className="max-w-3xl space-y-3">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                            <span className={`font-semibold ${tone.text}`}>{tone.label}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-slate-800">
                              Periode {activePeriod.periodLabel}
                            </span>
                            {activePeriod.effectiveDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Berlaku sejak {activePeriod.effectiveDate}</span>
                              </>
                            )}
                            {activePeriod.registrationNumber && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{activePeriod.registrationNumber}</span>
                              </>
                            )}
                          </div>

                          <h2 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                            {activePeriod.title}
                          </h2>
                          <p className="text-sm leading-relaxed text-slate-600">
                            {activePeriod.summary}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          {isLockedForGuest ? (
                            <button
                              type="button"
                              onClick={() => onOpenAuth?.()}
                              className="inline-flex items-center gap-2 rounded-lg border border-blue-900 bg-blue-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>Masuk Anggota untuk Unduh PDF PKB {activePeriod.periodLabel}</span>
                            </button>
                          ) : hasDownloadableDoc ? (
                            <>
                              <button
                                type="button"
                                disabled={downloadBusy}
                                onClick={handleDownloadPeriodDoc}
                                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60 whitespace-nowrap"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>
                                  {downloadBusy
                                    ? 'Mengunduh PDF...'
                                    : isPdfDoc
                                      ? `Unduh PDF PKB ${activePeriod.periodLabel}`
                                      : `Unduh Naskah PKB ${activePeriod.periodLabel}`}
                                </span>
                              </button>
                              {isPdfDoc && isExternalDoc && (
                                <a
                                  href={safeDocUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>Buka PDF</span>
                                </a>
                              )}
                            </>
                          ) : currentUser && onOpenPortal ? (
                            <button
                              type="button"
                              onClick={onOpenPortal}
                              className="inline-flex items-center gap-2 rounded-lg border border-blue-900 bg-white px-4 py-2.5 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-50 whitespace-nowrap"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Lihat di Arsip Dokumen Portal
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {downloadError && (
                        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                          {downloadError}
                        </div>
                      )}

                      {activePeriod.highlightChanges && activePeriod.highlightChanges.length > 0 && (
                        <div className="mt-6 border-t border-slate-100 pt-5">
                          <p className="text-xs font-bold tracking-wide text-slate-900">
                            Pokok Kesepakatan &amp; Pembaruan Periode {activePeriod.periodLabel}
                          </p>
                          <ul className="mt-3 grid grid-cols-1 gap-2.5 text-sm leading-relaxed text-slate-700 md:grid-cols-2">
                            {activePeriod.highlightChanges.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-2.5">
                                <span className="mt-0.5 font-mono text-xs font-semibold text-blue-900 tabular-nums">
                                  0{idx + 1}.
                                </span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>
                  );
                })()}

                {/* Sub-Tab Switcher: Naskah Lengkap Per Halaman vs Ringkasan Pasal */}
                {activePeriodPages.length > 0 && (
                  <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setPeriodContentView('pages')}
                        className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          periodContentView === 'pages'
                            ? 'bg-white text-blue-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>
                          {hasLockedPagesForGuest
                            ? `Pratinjau Naskah (Hal. 1–${activePeriodPages.length} / ${trueTotalPages})`
                            : `Naskah Lengkap Per Halaman (${trueTotalPages} Hal.)`}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPeriodContentView('clauses')}
                        className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          periodContentView === 'clauses'
                            ? 'bg-white text-blue-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Ringkasan Pasal &amp; Topik ({filteredClauses.length})</span>
                      </button>
                    </div>

                    {periodContentView === 'pages' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                          <button
                            type="button"
                            onClick={() => setPageDisplayMode('all')}
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              pageDisplayMode === 'all'
                                ? 'bg-blue-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {hasLockedPagesForGuest
                              ? `Halaman Terbuka (${filteredPages.length})`
                              : `Semua Halaman (${filteredPages.length})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPageDisplayMode('single');
                              if (
                                filteredPages.length > 0 &&
                                !filteredPages.some((p) => p.pageNumber === focusedPageNumber)
                              ) {
                                setFocusedPageNumber(filteredPages[0].pageNumber);
                              }
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              pageDisplayMode === 'single'
                                ? 'bg-blue-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Fokus 1 Halaman
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activePeriodPages.length > 0 && periodContentView === 'pages' ? (
                  <div className="space-y-6">
                    {/* Quick Page Jump Index */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Daftar Halaman Naskah Resmi PKB {activePeriod.periodLabel}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {hasLockedPagesForGuest
                              ? `Mode Tamu hanya membuka halaman 1 sampai ${activePeriodPages.length} dari total ${trueTotalPages} halaman. Halaman ${activePeriodPages.length + 1}–${trueTotalPages} tertutup dan dapat dibuka lengkap (halaman 1–selesai) setelah login anggota.`
                              : `Seluruh isi buku PKB PT. Nulab Pharmaceutical Indonesia & SPM disusun per halaman sesuai dokumen PDF resmi (${trueTotalPages} halaman).`}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-blue-900 tabular-nums">
                          {hasLockedPagesForGuest
                            ? `${filteredPages.length} Terbuka · ${lockedPageNumbers.length} Tertutup (${trueTotalPages} Hal.)`
                            : `${filteredPages.length} / ${trueTotalPages} Halaman Ditampilkan`}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {activePeriodPages.map((pg) => {
                          const isMatched = filteredPages.some((fp) => fp.pageNumber === pg.pageNumber);
                          const isCurrent =
                            pageDisplayMode === 'single' && focusedPageNumber === pg.pageNumber;
                          return (
                            <button
                              key={pg.pageNumber}
                              type="button"
                              disabled={!isMatched}
                              onClick={() => {
                                setFocusedPageNumber(pg.pageNumber);
                                if (pageDisplayMode === 'all') {
                                  const el = document.getElementById(`pkb-page-${pg.pageNumber}`);
                                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }
                              }}
                              title={pg.title}
                              className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors ${
                                isCurrent
                                  ? 'border-blue-900 bg-blue-900 text-white'
                                  : isMatched
                                    ? 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-900 hover:bg-blue-50 hover:text-blue-900'
                                    : 'cursor-not-allowed border-slate-100 bg-slate-50/40 text-slate-300'
                              }`}
                            >
                              Hal. {pg.pageNumber}
                            </button>
                          );
                        })}

                        {lockedPageNumbers.map((lockedNum) => (
                          <button
                            key={`locked-${lockedNum}`}
                            type="button"
                            onClick={() => onOpenAuth?.()}
                            title={`Halaman ${lockedNum} tertutup untuk Tamu. Login Anggota untuk membaca halaman 1–${trueTotalPages}.`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100/80 px-2.5 py-1 font-mono text-xs font-medium text-slate-500 tabular-nums transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                          >
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>Hal. {lockedNum}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredPages.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
                        <p className="text-sm font-semibold text-slate-700">
                          {hasLockedPagesForGuest
                            ? `Tidak ada halaman pratinjau (Hal. 1–${activePeriodPages.length}) yang memuat kata kunci "${laborSearch}".`
                            : `Tidak ada halaman naskah PKB yang memuat kata kunci "${laborSearch}".`}
                        </p>
                        {hasLockedPagesForGuest && (
                          <p className="mt-2 text-xs text-slate-500">
                            Kata kunci tersebut mungkin berada di halaman {activePeriodPages.length + 1}–{trueTotalPages} yang hanya terbuka untuk anggota yang sudah login.
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={resetLaborFilters}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {hasLockedPagesForGuest ? `Tampilkan Hal. 1–${activePeriodPages.length}` : 'Tampilkan Semua Halaman'}
                          </button>
                          {hasLockedPagesForGuest && (
                            <button
                              type="button"
                              onClick={() => onOpenAuth?.()}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              Login untuk Buka Halaman 1–{trueTotalPages}
                            </button>
                          )}
                        </div>
                      </div>
                    ) : pageDisplayMode === 'single' ? (
                      (() => {
                        const currentIndex = Math.max(
                          0,
                          filteredPages.findIndex((p) => p.pageNumber === focusedPageNumber)
                        );
                        const page = filteredPages[currentIndex] || filteredPages[0];
                        const prevPage = currentIndex > 0 ? filteredPages[currentIndex - 1] : null;
                        const nextPage =
                          currentIndex < filteredPages.length - 1
                            ? filteredPages[currentIndex + 1]
                            : null;

                        return (
                          <div className="space-y-6">
                            <article
                              id={`pkb-page-${page.pageNumber}`}
                              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-6 py-4">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-mono font-bold text-blue-900 tabular-nums">
                                    Halaman {page.pageNumber}
                                  </span>
                                  {page.bookPageRange && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-300">·</span>
                                      <span className="font-medium text-slate-700">{page.bookPageRange}</span>
                                    </>
                                  )}
                                  {page.sectionLabel && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-300">·</span>
                                      <span className="text-slate-500">{page.sectionLabel}</span>
                                    </>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={!prevPage}
                                    onClick={() => prevPage && setFocusedPageNumber(prevPage.pageNumber)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                    Sebelumnya
                                  </button>
                                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                                    {page.pageNumber} / {trueTotalPages}
                                  </span>
                                  {nextPage ? (
                                    <button
                                      type="button"
                                      onClick={() => setFocusedPageNumber(nextPage.pageNumber)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                      Berikutnya
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    </button>
                                  ) : hasLockedPagesForGuest ? (
                                    <button
                                      type="button"
                                      onClick={() => onOpenAuth?.()}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950"
                                    >
                                      <Lock className="h-3.5 w-3.5" />
                                      Hal. {activePeriodPages.length + 1} (Login)
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 opacity-40 cursor-not-allowed"
                                    >
                                      Berikutnya
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="p-6 sm:p-8">
                                <h3 className="text-xl font-bold text-slate-900 [text-wrap:balance]">
                                  {page.title}
                                </h3>
                                <div className="mt-5 max-w-4xl whitespace-pre-line text-sm leading-7 text-slate-700">
                                  {page.content}
                                </div>
                              </div>
                            </article>

                            {hasLockedPagesForGuest && (
                              <div className="rounded-xl border border-slate-300 bg-slate-50 p-6 sm:p-8">
                                <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                                  <div className="flex items-start gap-4">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-900">
                                      <Lock className="h-5 w-5" />
                                    </div>
                                    <div className="space-y-1.5">
                                      <p className="font-mono text-xs font-semibold text-blue-900 tabular-nums">
                                        Halaman {activePeriodPages.length + 1}–{trueTotalPages} Tertutup ({lockedPageNumbers.length} Halaman)
                                      </p>
                                      <h3 className="text-lg font-bold text-slate-900">
                                        Akses Halaman 1–{trueTotalPages} Khusus Anggota Login
                                      </h3>
                                      <p className="max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                                        Untuk pengunjung Tamu, naskah PKB {activePeriod.periodLabel} hanya dapat dibaca sampai halaman {activePeriodPages.length}. Masuk menggunakan akun Anggota SPM untuk membuka seluruh halaman (1–{trueTotalPages}) beserta dokumen PDF resmi.
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onOpenAuth?.()}
                                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-900 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap self-start md:self-center"
                                  >
                                    <Lock className="h-3.5 w-3.5" />
                                    <span>Login Anggota (Buka Hal. 1–{trueTotalPages})</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()
                    ) : (
                      <div className="space-y-6">
                        {filteredPages.map((page) => (
                          <article
                            key={page.pageNumber}
                            id={`pkb-page-${page.pageNumber}`}
                            className="scroll-mt-24 overflow-hidden rounded-xl border border-slate-200 bg-white"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/75 px-6 py-3.5 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-blue-900 tabular-nums">
                                  Halaman {page.pageNumber}
                                </span>
                                {page.bookPageRange && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-300">·</span>
                                    <span className="font-semibold text-slate-700">
                                      {page.bookPageRange}
                                    </span>
                                  </>
                                )}
                                {page.sectionLabel && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-300">·</span>
                                    <span className="text-slate-500">{page.sectionLabel}</span>
                                  </>
                                )}
                              </div>
                              <span className="font-mono text-slate-500 tabular-nums">
                                Halaman {page.pageNumber} dari {trueTotalPages}
                              </span>
                            </div>

                            <div className="p-6 sm:p-8">
                              <h3 className="text-lg font-bold leading-snug text-slate-900 sm:text-xl [text-wrap:balance]">
                                {page.title}
                              </h3>
                              <div className="mt-4 max-w-4xl whitespace-pre-line text-sm leading-7 text-slate-700">
                                {page.content}
                              </div>
                            </div>
                          </article>
                        ))}

                        {hasLockedPagesForGuest && (
                          <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-50">
                            <div className="border-b border-slate-200 bg-slate-100/80 px-6 py-3.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-800 tabular-nums">
                                  <Lock className="h-3.5 w-3.5 text-blue-900" />
                                  Halaman {activePeriodPages.length + 1} – {trueTotalPages} Tertutup
                                </span>
                                <span className="font-mono text-slate-500 tabular-nums">
                                  {lockedPageNumbers.length} halaman tersisa khusus Anggota Login
                                </span>
                              </div>
                            </div>
                            <div className="p-6 sm:p-8">
                              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                                <div className="max-w-2xl space-y-2">
                                  <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
                                    Sisa Naskah PKB {activePeriod.periodLabel} (Halaman {activePeriodPages.length + 1}–{trueTotalPages}) Hanya untuk Anggota Login
                                  </h3>
                                  <p className="text-sm leading-relaxed text-slate-600">
                                    Pengunjung tanpa login (Tamu) hanya dapat membaca sampai halaman {activePeriodPages.length}. Masuk sebagai anggota SPM untuk membuka halaman 1 sampai selesai ({trueTotalPages} halaman) serta mengunduh salinan PDF resmi.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onOpenAuth?.()}
                                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-900 px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap self-start lg:self-center"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>Login Anggota untuk Buka Halaman 1–{trueTotalPages}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : filteredClauses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                      Tidak ada pasal PKB yang cocok pada periode {activePeriod.periodLabel}.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Coba ubah kata kunci pencarian atau pilih topik ketenagakerjaan lainnya.
                    </p>
                    {hasLaborFilters && (
                      <button
                        type="button"
                        onClick={resetLaborFilters}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Tampilkan Semua Pasal
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    {filteredClauses.map((clause) => (
                      <article
                        key={clause.id}
                        className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-7"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-semibold text-blue-900">
                              {renderTopicIcon(clause.topic)}
                              <span className="font-mono">{clause.code}</span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="text-slate-600">{clause.topic}</span>
                            </div>

                            {clause.changeType !== 'Tetap' && (
                              <span
                                className={`font-semibold ${
                                  clause.changeType === 'Baru' ? 'text-blue-900' : 'text-emerald-700'
                                }`}
                              >
                                {clause.changeType}
                              </span>
                            )}
                          </div>

                          <h3 className="mt-2.5 text-xl font-bold leading-snug text-slate-900">
                            {clause.title}
                          </h3>
                          <p className="mt-3 text-sm leading-relaxed text-slate-600">
                            {clause.summary}
                          </p>

                          {clause.changeNote && (
                            <div className="mt-4 rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
                              <span className="font-semibold">Perubahan: </span>
                              {clause.changeNote}
                            </div>
                          )}
                        </div>

                        {clause.points.length > 0 && (
                          <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-700">
                            {clause.points.map((pt, idx) => (
                              <li key={idx}>· {pt}</li>
                            ))}
                          </ul>
                        )}
                      </article>
                    ))}
                  </div>
                )}

                {/* Guidance Callout */}
                <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
                  <div className="max-w-2xl">
                    <h3 className="text-sm font-bold text-slate-900">
                      Butuh Penjelasan Pasal di Unit Kerja Anda?
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Anggota aktif dapat berkonsultasi langsung dengan Bidang Advokasi atau bertanya kepada Asisten AI internal portal terkait penerapan pasal PKB {activePeriod.periodLabel}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (currentUser && onOpenPortal ? onOpenPortal() : onOpenAuth?.())}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <span>{currentUser ? 'Buka Portal Anggota' : 'Masuk Portal Anggota'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
                Belum ada dokumen periode PKB yang tersedia saat ini.
              </div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Article Reader Modal */}
      {selectedArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-blue-900">{selectedArticle.category}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{selectedArticle.publishedAt}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedArticle.readTime}</span>
                {selectedArticle.featured && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    <Star className="h-3 w-3" />
                    Sorotan
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup Artikel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 sm:p-8">
              <h2 className="text-2xl font-bold leading-tight text-slate-900 sm:text-3xl">
                {selectedArticle.title}
              </h2>

              {/* Structured Metadata Strip */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 pb-4 text-xs text-slate-600">
                <span>
                  Ditulis oleh <strong className="font-semibold text-slate-900">{selectedArticle.author}</strong>
                </span>
                {selectedArticle.sourceName && (
                  <span>
                    Sumber: <strong className="font-medium text-slate-800">{selectedArticle.sourceName}</strong>
                  </span>
                )}
                {selectedArticle.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {selectedArticle.location}
                  </span>
                )}
                {selectedArticle.departmentScope && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    {selectedArticle.departmentScope}
                  </span>
                )}
              </div>

              {selectedArticle.imageUrl && (
                <figure className="mt-6">
                  <div className="aspect-16/9 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                    <img
                      src={assetUrl(selectedArticle.imageUrl)}
                      alt={selectedArticle.imageCaption || selectedArticle.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {selectedArticle.imageCaption && (
                    <figcaption className="mt-2 text-xs italic text-slate-500">
                      {selectedArticle.imageCaption}
                    </figcaption>
                  )}
                </figure>
              )}

              <div className="mt-6 space-y-4 font-serif text-base leading-relaxed text-slate-700 whitespace-pre-line">
                {selectedArticle.content}
              </div>

              {/* Tags */}
              {selectedArticle.tags && selectedArticle.tags.length > 0 && (
                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <span className="text-xs font-semibold text-slate-500">Topik Terkait:</span>
                  {selectedArticle.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Galeri Foto Dokumentasi */}
              {selectedArticle.galleryUrls && selectedArticle.galleryUrls.length > 0 && (
                <div className="mt-8 border-t border-slate-200 pt-6">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Images className="h-4 w-4 text-blue-900" />
                      Galeri Foto Dokumentasi ({selectedArticle.galleryUrls.length})
                    </h3>
                    {lightboxImage && (
                      <button
                        type="button"
                        onClick={() => setLightboxImage(null)}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                      >
                        Tutup Pratinjau Besar
                      </button>
                    )}
                  </div>

                  {lightboxImage && (
                    <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                      <img
                        src={safeImageUrl(lightboxImage)}
                        alt="Pratinjau foto dokumentasi"
                        referrerPolicy="no-referrer"
                        className="max-h-96 w-full object-contain"
                      />
                    </div>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selectedArticle.galleryUrls.map((photoUrl, idx) => (
                      <button
                        key={`${photoUrl.slice(0, 32)}-${idx}`}
                        type="button"
                        onClick={() => setLightboxImage(lightboxImage === photoUrl ? null : photoUrl)}
                        className={`group overflow-hidden rounded-lg border bg-slate-100 text-left transition-colors ${
                          lightboxImage === photoUrl ? 'border-blue-900 ring-2 ring-blue-900/20' : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="aspect-4/3 overflow-hidden">
                          <img
                            src={safeImageUrl(photoUrl)}
                            alt={`Dokumentasi ${idx + 1} - ${selectedArticle.title}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Dokumen & Lampiran */}
              {selectedArticle.attachments && selectedArticle.attachments.length > 0 && (
                <div className="mt-8 border-t border-slate-200 pt-6">
                  <h3 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Paperclip className="h-4 w-4 text-blue-900" />
                    Dokumen &amp; Lampiran Resmi ({selectedArticle.attachments.length})
                  </h3>
                  <div className="mt-3 space-y-2.5">
                    {selectedArticle.attachments.map((att) => {
                      const isExternal = /^https?:\/\//i.test(att.url);
                      return (
                        <div
                          key={att.id}
                          className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-blue-900">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">{att.name}</p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {att.fileType} · {att.fileSize} · Diunggah {att.uploadedAt}
                              </p>
                            </div>
                          </div>
                          {isProtectedDownloadUrl(att.url) ? (
                            <button
                              type="button"
                              disabled={attachmentBusyId === att.id}
                              onClick={async () => {
                                if (!currentUser) {
                                  onOpenAuth?.();
                                  return;
                                }
                                setAttachmentBusyId(att.id);
                                try {
                                  await api.downloadProtectedFile(att.url, att.name);
                                } catch (err) {
                                  setDownloadError(
                                    err instanceof Error ? err.message : 'Gagal mengunduh lampiran.'
                                  );
                                } finally {
                                  setAttachmentBusyId(null);
                                }
                              }}
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-900 hover:text-white disabled:opacity-60 whitespace-nowrap"
                            >
                              <Download className="h-3.5 w-3.5" />
                              {attachmentBusyId === att.id ? 'Mengunduh...' : 'Unduh Lampiran'}
                            </button>
                          ) : (
                            <a
                              href={safeHrefUrl(att.url)}
                              download={isExternal ? undefined : att.name}
                              target={isExternal ? '_blank' : undefined}
                              rel={isExternal ? 'noopener noreferrer' : undefined}
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-900 hover:text-white whitespace-nowrap"
                            >
                              {isExternal ? (
                                <>
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  Buka Dokumen
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
                                  Unduh Lampiran
                                </>
                              )}
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
