import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Images,
  Link2,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from '../../lib/api';
import { assetUrl } from '../../lib/assetUrl';
import {
  DEFAULT_HERO_SLIDES,
  HERO_MOTION_OPTIONS,
  resolveHeroSettings,
} from '../../lib/heroSlides';
import { HeroMotionStyle, HeroSlide, MediaAsset, SystemSettings } from '../../types/spm';

interface HeroSlideshowEditorProps {
  settings: SystemSettings;
  mediaAssets?: MediaAsset[];
  onRefresh: () => Promise<void>;
}

export const HeroSlideshowEditor: React.FC<HeroSlideshowEditorProps> = ({
  settings,
  mediaAssets = [],
  onRefresh,
}) => {
  const resolvedInitial = resolveHeroSettings(settings);

  const [slides, setSlides] = useState<HeroSlide[]>(resolvedInitial.slides);
  const [autoPlay, setAutoPlay] = useState<boolean>(resolvedInitial.autoPlay);
  const [intervalSec, setIntervalSec] = useState<number>(resolvedInitial.intervalSec);
  const [motionStyle, setMotionStyle] = useState<HeroMotionStyle>(resolvedInitial.motionStyle);

  const [newImageUrl, setNewImageUrl] = useState('');
  const [newCaption, setNewCaption] = useState('');
  const [previewIdx, setPreviewIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const next = resolveHeroSettings(settings);
    setSlides(next.slides);
    setAutoPlay(next.autoPlay);
    setIntervalSec(next.intervalSec);
    setMotionStyle(next.motionStyle);
  }, [settings]);

  useEffect(() => {
    if (slides.length <= 1 || !autoPlay) return;
    const timer = window.setInterval(() => {
      setPreviewIdx((prev) => (prev + 1) % slides.length);
    }, Math.min(intervalSec, 6) * 1000);
    return () => window.clearInterval(timer);
  }, [autoPlay, intervalSec, slides.length]);

  const photoAssets = mediaAssets.filter((m) => m.kind === 'photo');
  const safePreviewIdx = slides.length > 0 ? previewIdx % slides.length : 0;
  const activePreviewSlide = slides[safePreviewIdx] || slides[0];

  const handleUploadSlideFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    setErrorMsg('');
    setNoticeMsg('');

    for (const file of files) {
      if (slides.length >= 12) {
        setErrorMsg('Maksimal 12 foto slide pada tampilan beranda.');
        break;
      }
      if (!allowed.includes(file.type)) {
        setErrorMsg('Format foto harus PNG, JPG/JPEG, WebP, atau GIF.');
        continue;
      }
      if (file.size > 8 * 1024 * 1024) {
        setErrorMsg(`File "${file.name}" melebihi batas 8 MB sebelum kompresi.`);
        continue;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawDataUrl) return;

        if (file.type === 'image/gif' && rawDataUrl.length <= 2_200_000) {
          setSlides((prev) => {
            if (prev.length >= 12) return prev;
            const baseTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
            return [
              ...prev,
              {
                id: `hero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                imageUrl: rawDataUrl,
                caption: baseTitle || 'Kegiatan & solidaritas anggota SPM Farmasi',
                alt: baseTitle || 'Dokumentasi SPM Farmasi',
                orderIndex: prev.length + 1,
              },
            ];
          });
          return;
        }

        const img = new Image();
        img.onload = () => {
          const maxSide = 1440;
          const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
          const width = Math.max(1, Math.round((img.width || maxSide) * scale));
          const height = Math.max(1, Math.round((img.height || maxSide) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, width, height);
          let optimized = canvas.toDataURL('image/jpeg', 0.86);
          if (optimized.length > 2_000_000) {
            optimized = canvas.toDataURL('image/jpeg', 0.72);
          }
          if (optimized.length > 2_200_000) {
            setErrorMsg(`Foto "${file.name}" terlalu besar setelah kompresi.`);
            return;
          }
          const baseTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
          setSlides((prev) => {
            if (prev.length >= 12) return prev;
            return [
              ...prev,
              {
                id: `hero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                imageUrl: optimized,
                caption: baseTitle || 'Kegiatan & solidaritas anggota SPM Farmasi',
                alt: baseTitle || 'Dokumentasi SPM Farmasi',
                orderIndex: prev.length + 1,
              },
            ];
          });
          setNoticeMsg('Foto berhasil ditambahkan ke daftar slide. Klik "Simpan Slideshow Beranda" untuk mempublikasikan.');
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddByUrl = () => {
    const cleanUrl = newImageUrl.trim();
    if (!cleanUrl) return;
    if (
      !cleanUrl.startsWith('/') &&
      !/^https?:\/\//i.test(cleanUrl) &&
      !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cleanUrl)
    ) {
      setErrorMsg('URL gambar harus diawali "/", "http://", atau "https://".');
      return;
    }
    if (slides.length >= 12) {
      setErrorMsg('Maksimal 12 foto slide pada tampilan beranda.');
      return;
    }
    const caption = newCaption.trim() || 'Dokumentasi kegiatan SPM Farmasi';
    setSlides((prev) => [
      ...prev,
      {
        id: `hero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        imageUrl: cleanUrl,
        caption,
        alt: caption,
        orderIndex: prev.length + 1,
      },
    ]);
    setNewImageUrl('');
    setNewCaption('');
    setErrorMsg('');
    setNoticeMsg('Tautan foto ditambahkan ke daftar. Klik "Simpan Slideshow Beranda" untuk menyimpan.');
  };

  const handleAddFromMediaLibrary = (assetUrlValue: string) => {
    if (!assetUrlValue) return;
    const asset = photoAssets.find((p) => p.url === assetUrlValue);
    if (!asset) return;
    if (slides.length >= 12) {
      setErrorMsg('Maksimal 12 foto slide pada tampilan beranda.');
      return;
    }
    const caption = asset.caption?.trim() || asset.name.replace(/\.[^/.]+$/, '');
    setSlides((prev) => [
      ...prev,
      {
        id: `hero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        imageUrl: asset.url,
        caption,
        alt: caption,
        orderIndex: prev.length + 1,
      },
    ]);
    setErrorMsg('');
    setNoticeMsg(`"${asset.name}" ditambahkan ke daftar slide beranda.`);
  };

  const handleMoveSlide = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((item, idx) => ({ ...item, orderIndex: idx + 1 }));
    });
  };

  const handleRemoveSlide = (id: string) => {
    if (slides.length <= 1) {
      setErrorMsg('Minimal harus terdapat 1 gambar untuk beranda.');
      return;
    }
    setSlides((prev) => prev.filter((s) => s.id !== id));
    setErrorMsg('');
  };

  const handleResetDefaults = () => {
    setSlides(DEFAULT_HERO_SLIDES);
    setAutoPlay(true);
    setIntervalSec(5);
    setMotionStyle('kenburns');
    setErrorMsg('');
    setNoticeMsg('Daftar slide dikembalikan ke 4 foto bawaan SPM. Klik "Simpan Slideshow Beranda" untuk menerapkan.');
  };

  const handleSaveHeroConfig = async () => {
    if (slides.length === 0) {
      setErrorMsg('Tambahkan minimal 1 gambar sebelum menyimpan.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateHeroSlides({
        heroSlides: slides.map((s, idx) => ({ ...s, orderIndex: idx + 1 })),
        heroAutoPlay: autoPlay,
        heroIntervalSec: intervalSec,
        heroMotionStyle: motionStyle,
      });
      setNoticeMsg('Slideshow gambar bergerak beranda berhasil disimpan dan langsung aktif di halaman depan.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan slideshow beranda.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-900">
            <Images className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Slideshow Gambar Bergerak Beranda ({slides.length}/12 Foto)
            </h2>
            <p className="text-xs text-slate-500">
              Atur foto yang berganti otomatis &amp; efek geraknya pada bagian utama halaman Beranda sesuai keinginan pengurus.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Paket Foto Bawaan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveHeroConfig}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {busy ? 'Menyimpan...' : 'Simpan Slideshow Beranda'}
          </button>
        </div>
      </div>

      {noticeMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {noticeMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Live Mini Preview & Motion Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-2">
          <div className="relative aspect-16/10 overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
            {activePreviewSlide && (
              <AnimatePresence mode="sync" initial={false}>
                <motion.img
                  key={`preview-${activePreviewSlide.id}-${safePreviewIdx}-${motionStyle}`}
                  src={assetUrl(activePreviewSlide.imageUrl)}
                  alt={activePreviewSlide.alt}
                  referrerPolicy="no-referrer"
                  initial={
                    motionStyle === 'slide'
                      ? { opacity: 0, x: 40 }
                      : motionStyle === 'zoom'
                        ? { opacity: 0, scale: 1.12 }
                        : { opacity: 0, scale: motionStyle === 'kenburns' ? 1.02 : 1 }
                  }
                  animate={
                    motionStyle === 'kenburns'
                      ? {
                          opacity: 1,
                          scale: 1.09,
                          x: 5,
                          transition: {
                            opacity: { duration: 0.6 },
                            scale: { duration: Math.min(intervalSec, 6), ease: 'linear' },
                            x: { duration: Math.min(intervalSec, 6), ease: 'easeInOut' },
                          },
                        }
                      : { opacity: 1, x: 0, scale: 1, transition: { duration: 0.6 } }
                  }
                  exit={{ opacity: 0, transition: { duration: 0.45 } }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </AnimatePresence>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-3 pt-8">
              <div className="flex items-end justify-between gap-2">
                <p className="text-xs font-medium text-white line-clamp-1">
                  {activePreviewSlide?.caption || 'Tanpa keterangan'}
                </p>
                {slides.length > 1 && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewIdx((prev) => (prev - 1 + slides.length) % slides.length)
                      }
                      className="rounded border border-white/25 bg-slate-950/60 p-1 text-white hover:bg-slate-950/85"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewIdx((prev) => (prev + 1) % slides.length)}
                      className="rounded border border-white/25 bg-slate-950/60 p-1 text-white hover:bg-slate-950/85"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Pratinjau langsung slide ke-{safePreviewIdx + 1} dari {slides.length} · Efek:{' '}
            <strong className="text-slate-700">
              {HERO_MOTION_OPTIONS.find((m) => m.value === motionStyle)?.label}
            </strong>
          </p>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {/* Pengaturan Efek & Durasi */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Efek Gerak &amp; Transisi
              </label>
              <select
                value={motionStyle}
                onChange={(e) => setMotionStyle(e.target.value as HeroMotionStyle)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-blue-900 focus:outline-hidden"
              >
                {HERO_MOTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Durasi Pergantian
              </label>
              <select
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-blue-900 focus:outline-hidden"
              >
                {[3, 4, 5, 6, 8, 10, 12, 15, 20].map((sec) => (
                  <option key={sec} value={sec}>
                    Setiap {sec} detik
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4 flex items-end">
              <label className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={autoPlay}
                  onChange={(e) => setAutoPlay(e.target.checked)}
                />
                <Play className="h-3.5 w-3.5 text-blue-900 shrink-0" />
                <span>Berganti Otomatis</span>
              </label>
            </div>
          </div>

          {/* Tambah Foto Baru */}
          <div className="space-y-2.5 rounded-lg border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-950">
                <Upload className="h-3.5 w-3.5" />
                Unggah Foto dari Perangkat
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  onChange={handleUploadSlideFiles}
                  className="hidden"
                />
              </label>

              {photoAssets.length > 0 && (
                <select
                  value=""
                  onChange={(e) => handleAddFromMediaLibrary(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="">+ Pilih foto dari Galeri Media Organisasi...</option>
                  {photoAssets.map((asset) => (
                    <option key={asset.id} value={asset.url}>
                      {asset.caption ? `${asset.name} (${asset.caption})` : asset.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="relative sm:col-span-5">
                <Link2 className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Atau tempel URL foto (https://...)"
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-2.5 pl-8 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <input
                type="text"
                value={newCaption}
                onChange={(e) => setNewCaption(e.target.value)}
                placeholder="Keterangan singkat pada foto..."
                className="sm:col-span-5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleAddByUrl}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Tambah
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Daftar Urutan Slide Aktif */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Daftar Urutan Foto Beranda ({slides.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {slides.map((slide, idx) => (
            <div
              key={`${slide.id}-${idx}`}
              className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3"
            >
              <button
                type="button"
                onClick={() => setPreviewIdx(idx)}
                className="relative h-16 w-24 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-200"
                title="Klik untuk pratinjau slide ini"
              >
                <img
                  src={assetUrl(slide.imageUrl)}
                  alt={slide.alt || slide.caption}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-1 top-1 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  #{idx + 1}
                </span>
              </button>

              <div className="min-w-0 flex-1 space-y-1.5">
                <input
                  type="text"
                  value={slide.caption}
                  onChange={(e) =>
                    setSlides((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, caption: e.target.value, alt: e.target.value || item.alt }
                          : item
                      )
                    )
                  }
                  placeholder="Keterangan / caption foto yang tampil di beranda..."
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[10px] text-slate-400">
                    {slide.imageUrl.startsWith('data:') ? 'Foto unggahan langsung' : slide.imageUrl}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveSlide(idx, -1)}
                      title="Geser naik"
                      className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => handleMoveSlide(idx, 1)}
                      title="Geser turun"
                      className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={slides.length <= 1}
                      onClick={() => handleRemoveSlide(slide.id)}
                      title="Hapus dari slideshow"
                      className="rounded border border-red-200 bg-white p-1 text-red-700 hover:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
