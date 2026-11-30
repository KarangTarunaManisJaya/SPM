import React, { useState } from 'react';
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
} from 'lucide-react';
import { NewsArticle, NewsCategory } from '../../types/spm';
import { assetUrl, safeHrefUrl } from '../../lib/assetUrl';

interface NewsAndLaborPageProps {
  mode: 'berita' | 'ketenagakerjaan';
  news: NewsArticle[];
  selectedArticle: NewsArticle | null;
  onSelectArticle: (article: NewsArticle | null) => void;
  onSwitchMode: (mode: 'berita' | 'ketenagakerjaan') => void;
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

const LABOR_GUIDES = [
  {
    code: 'PKB Pasal 18–20',
    title: 'Perhitungan Upah Lembur Hari Kerja & Hari Libur Resmi',
    summary:
      'Waktu kerja standar adalah 40 jam/minggu. Kelebihan jam kerja di hari biasa dihitung 1,5x upah sejam untuk jam pertama dan 2x untuk jam berikutnya. Kerja pada hari libur resmi dihitung 2x untuk 7/8 jam pertama, 3x untuk jam ke-8/9, dan 4x untuk jam berikutnya.',
    points: [
      'Wajib disertai Surat Perintah Lembur (SPL) tertulis atau elektronik sebelum pelaksanaan.',
      'Revisi selisih absensi finger print dapat diajukan melalui Koordinator Departemen maksimal 3 hari kerja.',
    ],
  },
  {
    code: 'Standar K3 & CPOB',
    title: 'Hak Keselamatan Penanganan Bahan Aktif Farmasi & Ruang Steril',
    summary:
      'Setiap pekerja di QC, R&D, Microbiology, Laboratory, dan Production steril berhak atas alat pelindung diri (APD) yang memadai, pengujian kualitas udara ruang kerja, serta pemeriksaan kesehatan khusus (MCU) berkala tanpa pemotongan gaji.',
    points: [
      'Pekerja berhak menghentikan pekerjaan sementara apabila fume hood atau sistem isolasi B3 mengalami gangguan fungsi.',
      'Tunjangan risiko kerja berlaku proporsional sesuai tingkat paparan unit kerja.',
    ],
  },
  {
    code: 'PKB Pasal 28–31',
    title: 'Hak Cuti Normatif, Cuti Haid, Cuti Melahirkan & Izin Khusus',
    summary:
      'Cuti tahunan 12 hari kerja (plus tambahan masa kerja), cuti melahirkan 3 bulan penuh dengan upah tetap 100%, cuti haid hari ke-1 & ke-2 sesuai keterangan medis klinik, serta izin menikah/kelahiran anak/duka keluarga inti.',
    points: [
      'Pengambilan cuti normatif tidak menggugurkan komponen tunjangan tetap maupun bonus tahunan.',
      'Penolakan cuti sepihak tanpa alasan operasional mendesak dapat diadukan melalui Portal Advokasi.',
    ],
  },
  {
    code: 'LKS Bipartit & PHI',
    title: 'Prosedur Penyelesaian Keluh Kesah & Pendampingan Sanksi Disiplin',
    summary:
      'Setiap anggota yang dipanggil untuk proses klarifikasi atau teguran berhak didampingi oleh Pengurus Bidang Advokasi SPM sejak tahap awal di tingkat departemen hingga perundingan LKS Bipartit.',
    points: [
      'Gunakan fitur Pengaduan & Konsultasi di Portal Anggota untuk menerbitkan surat kuasa pendampingan resmi.',
      'Seluruh catatan pengaduan dijaga kerahasiaannya oleh Tim Advokasi SPM.',
    ],
  },
];

export const NewsAndLaborPage: React.FC<NewsAndLaborPageProps> = ({
  mode,
  news,
  selectedArticle,
  onSelectArticle,
  onSwitchMode,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | NewsCategory>('Semua');
  const [search, setSearch] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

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

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-6 py-12">
      {/* Header + Sub-Mode Switcher */}
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-blue-900">Pusat Informasi & Edukasi Pekerja</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {mode === 'berita' ? 'Berita dan Informasi Organisasi' : 'Informasi Ketenagakerjaan & PKB'}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            {mode === 'berita'
              ? 'Publikasi resmi berita organisasi, hasil perundingan bipartit, peraturan perusahaan, dan dokumentasi kegiatan pekerja.'
              : 'Referensi cepat hak normatif pekerja farmasi, perhitungan lembur, standar keselamatan K3 CPOB, dan prosedur advokasi.'}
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
            Berita & Artikel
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
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          {LABOR_GUIDES.map((guide, i) => (
            <div key={guide.code} className="rounded-xl border border-slate-200 bg-white p-7">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                {i === 0 && <Clock className="h-4 w-4" />}
                {i === 1 && <Shield className="h-4 w-4" />}
                {i === 2 && <BookOpen className="h-4 w-4" />}
                {i === 3 && <FileCheck className="h-4 w-4" />}
                <span>{guide.code}</span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-slate-900">{guide.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{guide.summary}</p>
              <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-700">
                {guide.points.map((pt, idx) => (
                  <li key={idx}>· {pt}</li>
                ))}
              </ul>
            </div>
          ))}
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
                        src={assetUrl(lightboxImage)}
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
                            src={assetUrl(photoUrl)}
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
                    Dokumen & Lampiran Resmi ({selectedArticle.attachments.length})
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
