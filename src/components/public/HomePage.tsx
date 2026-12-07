import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Images,
  MapPin,
  Paperclip,
  Pause,
  Play,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { PublicOverviewResponse } from '../../lib/api';
import { assetUrl } from '../../lib/assetUrl';
import { currentJakartaYear } from '../../lib/jakartaTime';
import { resolveHeroSettings } from '../../lib/heroSlides';
import { NewsArticle, PublicUser } from '../../types/spm';
import { PublicPage } from './PublicHeader';

interface HomePageProps {
  data: PublicOverviewResponse;
  currentUser: PublicUser | null;
  onNavigate: (page: PublicPage) => void;
  onOpenAuth: () => void;
  onOpenPortal: () => void;
  onSelectNews: (article: NewsArticle) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  data,
  currentUser,
  onNavigate,
  onOpenAuth,
  onOpenPortal,
  onSelectNews,
}) => {
  const [ketuaImgError, setKetuaImgError] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [failedSlideIds, setFailedSlideIds] = useState<Record<string, boolean>>({});

  const { settings, stats, announcements, news, events } = data;
  const { slides, autoPlay, intervalSec, motionStyle } = resolveHeroSettings(settings);
  const safeIdx = slides.length > 0 ? slideIdx % slides.length : 0;
  const activeSlide = slides[safeIdx] || slides[0];

  useEffect(() => {
    setSlideIdx((prev) => (slides.length > 0 ? prev % slides.length : 0));
  }, [slides.length]);

  useEffect(() => {
    if (!autoPlay || isPaused || isHovered || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideDir(1);
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, intervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoPlay, intervalSec, isHovered, isPaused, slides.length]);

  const goToPrevSlide = () => {
    if (slides.length <= 1) return;
    setSlideDir(-1);
    setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goToNextSlide = () => {
    if (slides.length <= 1) return;
    setSlideDir(1);
    setSlideIdx((prev) => (prev + 1) % slides.length);
  };

  const goToSlide = (targetIndex: number) => {
    if (targetIndex === safeIdx || targetIndex < 0 || targetIndex >= slides.length) return;
    setSlideDir(targetIndex > safeIdx ? 1 : -1);
    setSlideIdx(targetIndex);
  };

  const getSlideAnimationProps = () => {
    if (motionStyle === 'slide') {
      return {
        initial: { opacity: 0, x: slideDir * 48, scale: 1.02 },
        animate: {
          opacity: 1,
          x: 0,
          scale: 1.02,
          transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
        },
        exit: {
          opacity: 0,
          x: -slideDir * 48,
          transition: { duration: 0.45, ease: 'easeInOut' as const },
        },
      };
    }
    if (motionStyle === 'zoom') {
      return {
        initial: { opacity: 0, scale: 1.12 },
        animate: {
          opacity: 1,
          scale: 1,
          transition: {
            opacity: { duration: 0.6 },
            scale: { duration: Math.min(intervalSec, 5), ease: 'easeOut' as const },
          },
        },
        exit: {
          opacity: 0,
          scale: 0.97,
          transition: { duration: 0.5 },
        },
      };
    }
    if (motionStyle === 'fade') {
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1, transition: { duration: 0.75, ease: 'easeOut' as const } },
        exit: { opacity: 0, transition: { duration: 0.65, ease: 'easeIn' as const } },
      };
    }
    // 'kenburns' default: gentle zoom & horizontal drift
    return {
      initial: { opacity: 0, scale: 1.02, x: -6 },
      animate: {
        opacity: 1,
        scale: 1.09,
        x: 6,
        transition: {
          opacity: { duration: 0.7 },
          scale: { duration: intervalSec, ease: 'linear' as const },
          x: { duration: intervalSec, ease: 'easeInOut' as const },
        },
      },
      exit: {
        opacity: 0,
        transition: { duration: 0.65 },
      },
    };
  };

  const slideAnim = getSlideAnimationProps();

  return (
    <div className="space-y-16 pb-16">
      {/* Important Announcements Strip */}
      {announcements.length > 0 && (
        <div className="border-b border-slate-200 bg-slate-900 text-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 sm:items-center">
              <span className="shrink-0 text-xs font-semibold tracking-wide text-amber-300">
                Pengumuman Penting
              </span>
              <span className="hidden text-slate-500 sm:inline">·</span>
              <p className="text-xs sm:text-sm text-slate-100">
                {announcements[0].title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => (currentUser ? onOpenPortal() : onOpenAuth())}
              className="shrink-0 text-xs font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap"
            >
              {currentUser ? 'Buka Portal Anggota' : 'Masuk untuk Partisipasi'}
            </button>
          </div>
        </div>
      )}

      {/* Hero Section: Asymmetric Split with Dynamic Moving Slideshow */}
      <section className="mx-auto max-w-7xl px-6 pt-8">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6 py-2">
            <div>
              <p className="text-xs font-semibold tracking-wider text-blue-900">
                {settings.companySector} · Periode {settings.activePeriod}
              </p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl text-balance leading-[1.15]">
                Serikat Pekerja Mandiri untuk Kesejahteraan & Keadilan di Industri Farmasi
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                {settings.organizationName} menaungi seluruh pekerja lintas 24 departemen produksi, laboratorium mutu, teknik, hingga distribusi guna menjamin perlindungan hak normatif, keselamatan kerja CPOB, dan dialog bipartit yang bermartabat.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              {currentUser ? (
                <button
                  type="button"
                  onClick={onOpenPortal}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap shrink-0"
                >
                  Masuk ke Portal Anggota
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-950 whitespace-nowrap shrink-0"
                >
                  Login / Daftar Anggota
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('tentang')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Pelajari AD/ART & Visi Misi
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              className="group relative h-full min-h-[300px] lg:min-h-[360px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900"
            >
              {activeSlide && !failedSlideIds[activeSlide.id] ? (
                <AnimatePresence mode="sync" initial={false}>
                  <motion.img
                    key={`${activeSlide.id}-${safeIdx}`}
                    src={assetUrl(activeSlide.imageUrl)}
                    alt={activeSlide.alt || activeSlide.caption || settings.organizationName}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedSlideIds((prev) => ({ ...prev, [activeSlide.id]: true }))
                    }
                    initial={slideAnim.initial}
                    animate={slideAnim.animate}
                    exit={slideAnim.exit}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </AnimatePresence>
              ) : (
                <div className="flex h-full min-h-[300px] flex-col items-center justify-center bg-slate-100 p-8 text-center">
                  <Users className="h-10 w-10 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">{settings.organizationName}</p>
                </div>
              )}

              {/* Bottom Caption & Interactive Slide Controls */}
              {slides.length > 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-4 pt-12">
                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {activeSlide?.caption && (
                        <p className="text-xs sm:text-sm font-medium text-white line-clamp-2 drop-shadow-xs">
                          {activeSlide.caption}
                        </p>
                      )}
                      {slides.length > 1 && (
                        <div className="pointer-events-auto mt-2.5 flex items-center gap-1.5">
                          {slides.map((s, idx) => (
                            <button
                              key={`${s.id}-${idx}`}
                              type="button"
                              onClick={() => goToSlide(idx)}
                              aria-label={`Tampilkan foto ke-${idx + 1}`}
                              className={`h-1.5 rounded-xs transition-all ${
                                idx === safeIdx
                                  ? 'w-7 bg-white'
                                  : 'w-3 bg-white/40 hover:bg-white/70'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {slides.length > 1 && (
                      <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
                        <span className="mr-1 font-mono text-[11px] font-semibold text-white/90 tabular-nums">
                          {safeIdx + 1}/{slides.length}
                        </span>
                        {autoPlay && (
                          <button
                            type="button"
                            onClick={() => setIsPaused((prev) => !prev)}
                            title={isPaused ? 'Lanjutkan pergantian otomatis' : 'Jeda sementara'}
                            aria-label={isPaused ? 'Putar slideshow' : 'Jeda slideshow'}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-white/25 bg-slate-950/55 text-white backdrop-blur-xs transition-colors hover:bg-slate-950/80"
                          >
                            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={goToPrevSlide}
                          title="Foto sebelumnya"
                          aria-label="Foto sebelumnya"
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-white/25 bg-slate-950/55 text-white backdrop-blur-xs transition-colors hover:bg-slate-950/80"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={goToNextSlide}
                          title="Foto berikutnya"
                          aria-label="Foto berikutnya"
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-white/25 bg-slate-950/55 text-white backdrop-blur-xs transition-colors hover:bg-slate-950/80"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column KPI Strip */}
        <div className="mt-10 grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-4">
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500">Total Anggota Aktif</p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {stats.totalMembers.toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-xs text-slate-500">Pekerja terdaftar lintas shift</p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500">Departemen Terwakili</p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {stats.activeDepartments} / {stats.totalDepartments}
            </p>
            <p className="mt-1 text-xs text-slate-500">Unit farmasi operasional aktif</p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500">Pengurus Aktif</p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {stats.activeOfficers}
            </p>
            <p className="mt-1 text-xs text-slate-500">Masa bakti {settings.activePeriod}</p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500">Kasus Bipartit Selesai</p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
              {stats.resolvedCases}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tahun {stats.bipartitYear || currentJakartaYear()} · Direset tiap tahun
            </p>
          </div>
        </div>
      </section>

      {/* Sambutan Ketua & Visi Misi */}
      <section className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 gap-10 rounded-xl border border-slate-200 bg-white p-8 lg:grid-cols-12 lg:p-10">
          <div className="lg:col-span-5 flex flex-col justify-between gap-6">
            <div className="flex items-start gap-5">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                {!ketuaImgError ? (
                  <img
                    src={assetUrl('/src/assets/images/spm_ketua_portrait_1795078412954.jpg')}
                    alt={`Potret ${settings.chairmanName}, Ketua SPM Farmasi`}
                    referrerPolicy="no-referrer"
                    onError={() => setKetuaImgError(true)}
                    className="h-full w-full object-cover object-[50%_22%]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-100 text-lg font-bold text-slate-600">
                    {(settings.chairmanName || 'KS')
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase() || '')
                      .join('') || 'KS'}
                  </div>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-blue-900">Sambutan Ketua Umum</p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">{settings.chairmanName}</h2>
                <p className="text-xs text-slate-500">Ketua {settings.shortName} · Periode {settings.activePeriod}</p>
              </div>
            </div>

            <blockquote className="font-serif text-lg leading-relaxed text-slate-800 italic">
              “{settings.chairmanWelcomeQuote}”
            </blockquote>

            <div className="border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => onNavigate('struktur')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-900 hover:underline"
              >
                Lihat Susunan Pengurus Lengkap
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 border-t border-slate-200 pt-8 lg:border-t-0 lg:border-l lg:pl-10 lg:pt-0">
            <p className="text-xs font-semibold text-slate-500">Arah & Landasan Organisasi</p>
            <h3 className="mt-1 text-2xl font-bold text-slate-900">Visi & Misi SPM Farmasi</h3>

            <div className="mt-6 space-y-6">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">Visi Organisasi</h4>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Mewujudkan pekerja industri farmasi yang sejahtera, terlindungi secara hukum, sehat dalam standar keselamatan kerja tertinggi, serta menjadi mitra strategis perusahaan dalam menciptakan hubungan industrial yang harmonis dan berkelanjutan.
                </p>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900">Misi Strategis</h4>
                <ul className="mt-2 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-900" />
                    <span>Mengawal perundingan dan implementasi Perjanjian Kerja Bersama (PKB) yang adil bagi seluruh departemen produksi, laboratorium, logistik, dan korporat.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-900" />
                    <span>Menjamin perlindungan K3 khusus paparan bahan kimia aktif farmasi, ergonomi lini kemas, serta keseimbangan beban kerja shift malam.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-900" />
                    <span>Menyelenggarakan pendidikan hukum ketenagakerjaan, transparansi keuangan iuran, dan layanan advokasi cepat berbasis portal digital anggota.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Berita Terbaru & Agenda Kegiatan */}
      <section className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Berita Terbaru */}
          <div className="lg:col-span-7">
            <div className="flex items-end justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-blue-900">Kabar Organisasi</p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">Berita & Informasi Terbaru</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('berita')}
                className="text-sm font-semibold text-blue-900 hover:underline whitespace-nowrap shrink-0"
              >
                Semua Berita
              </button>
            </div>

            <div className="mt-6 divide-y divide-slate-200">
              {news.length === 0 && !currentUser ? (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                  <p>Berita dan informasi organisasi hanya dapat diakses oleh anggota SPM yang telah login.</p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="mt-3 font-semibold text-blue-900 hover:underline"
                  >
                    Login Anggota untuk Membaca &rarr;
                  </button>
                </div>
              ) : (
                news.slice(0, 4).map((item) => {
                  const attachmentCount = item.attachments?.length || 0;
                  const galleryCount = item.galleryUrls?.length || 0;

                  return (
                    <article key={item.id} className="py-5 first:pt-0">
                      <div className="flex items-start gap-4">
                        {item.imageUrl && (
                          <button
                            type="button"
                            onClick={() => onSelectNews(item)}
                            className="hidden h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 sm:block"
                          >
                            <img
                              src={assetUrl(item.imageUrl)}
                              alt={item.imageCaption || item.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
                            />
                          </button>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-medium text-blue-900">{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{item.publishedAt}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.readTime}</span>
                            {item.featured && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                <Star className="h-3 w-3" />
                                Sorotan
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectNews(item)}
                            className="mt-1.5 block text-left text-base font-semibold text-slate-900 hover:text-blue-900 transition-colors"
                          >
                            {item.title}
                          </button>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 line-clamp-2">
                            {item.summary}
                          </p>
                          {(item.location || galleryCount > 0 || attachmentCount > 0) && (
                            <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-500">
                              {item.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-slate-400" />
                                  {item.location}
                                </span>
                              )}
                              {galleryCount > 0 && (
                                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                  <Images className="h-3 w-3 text-blue-900" />
                                  {galleryCount} Foto
                                </span>
                              )}
                              {attachmentCount > 0 && (
                                <span className="inline-flex items-center gap-1 font-medium text-blue-900">
                                  <Paperclip className="h-3 w-3" />
                                  {attachmentCount} Dokumen
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>

          {/* Agenda Kegiatan */}
          <div className="lg:col-span-5">
            <div className="flex items-end justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-blue-900">Jadwal Mendatang</p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">Agenda Kegiatan</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('agenda')}
                className="text-sm font-semibold text-blue-900 hover:underline whitespace-nowrap shrink-0"
              >
                Kalender Penuh
              </button>
            </div>

            <div className="mt-6 space-y-4">
              {events.length === 0 && !currentUser ? (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                  <p>Agenda kegiatan dan pendaftaran peserta khusus bagi anggota SPM yang telah login.</p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="mt-3 font-semibold text-blue-900 hover:underline"
                  >
                    Login Anggota untuk Melihat Agenda &rarr;
                  </button>
                </div>
              ) : (
                events.slice(0, 4).map((evt) => (
                  <div
                    key={evt.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{evt.category}</span>
                      <span className="font-mono tabular-nums">
                        {evt.registeredUserIds.length + evt.registeredGuests.length}/{evt.quota} peserta
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{evt.title}</h3>
                    <div className="mt-3 flex flex-col gap-1 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span className="tabular-nums">{evt.date} · {evt.time}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span>{evt.location}</span>
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
