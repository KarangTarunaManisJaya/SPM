import React, { useState } from 'react';
import { BookOpen, Scale, FileText, CheckCircle2, Download, X } from 'lucide-react';
import { safeHrefUrl } from '../../lib/assetUrl';
import { SystemSettings, UnionDocument } from '../../types/spm';

interface AboutPageProps {
  settings: SystemSettings;
  publicDocuments: UnionDocument[];
}

const AD_ART_CHAPTERS = [
  {
    id: 'bab1',
    title: 'BAB I · Nama, Sifat, dan Kedudukan',
    content:
      'Organisasi ini bernama Serikat Pekerja Mandiri Farmasi (SPM Farmasi), bersifat independen, demokratis, dan bebas dari intervensi pihak mana pun. Berkedudukan di lingkungan kawasan industri manufaktur dan laboratorium farmasi serta tercatat resmi pada Dinas Ketenagakerjaan setempat.',
  },
  {
    id: 'bab2',
    title: 'BAB II · Asas, Tujuan, dan Fungsi',
    content:
      'SPM Farmasi berasaskan Pancasila dan UUD 1945 dengan tujuan melindungi, membela hak dan kepentingan pekerja farmasi, meningkatkan kesejahteraan keluarga pekerja, serta menciptakan hubungan industrial yang harmonis, dinamis, dan berkeadilan sesuai ketentuan UU No. 21 Tahun 2000.',
  },
  {
    id: 'bab3',
    title: 'BAB III · Keanggotaan, Hak, dan Kewajiban',
    content:
      'Setiap pekerja tetap maupun kontrak (PKWT) di seluruh 24 departemen perusahaan farmasi berhak menjadi anggota secara sukarela tanpa diskriminasi. Anggota berhak memperoleh perlindungan advokasi, suara dalam musyawarah & e-voting, serta wajib mematuhi AD/ART dan membayar iuran bulanan secara transparan.',
  },
  {
    id: 'bab4',
    title: 'BAB IV · Struktur Kepengurusan & Musyawarah',
    content:
      'Kedaulatan tertinggi berada di tangan anggota melalui Musyawarah Anggota. Pengurus dipilih secara langsung dan demokratis untuk masa bakti 3 (tiga) tahun, terdiri dari Ketua, Wakil Ketua, Sekretaris, Wakil Sekretaris, Bendahara, Wakil Bendahara, Kepala Bidang, dan Koordinator 24 Departemen.',
  },
  {
    id: 'bab5',
    title: 'BAB V · Keuangan dan Transparansi Aset',
    content:
      'Sumber keuangan utama berasal dari iuran anggota via pemotongan payroll resmi sebesar Rp 25.000/bulan. Pengelolaan kas diaudit secara berkala dan dilaporkan terbuka kepada seluruh anggota melalui Portal Anggota setiap triwulan.',
  },
];

export const AboutPage: React.FC<AboutPageProps> = ({ settings, publicDocuments }) => {
  const [selectedChapter, setSelectedChapter] = useState(AD_ART_CHAPTERS[0].id);
  const [previewDoc, setPreviewDoc] = useState<UnionDocument | null>(null);

  const activeChapter = AD_ART_CHAPTERS.find((c) => c.id === selectedChapter) || AD_ART_CHAPTERS[0];

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-6 py-12">
      {/* Header */}
      <div className="border-b border-slate-200 pb-8">
        <p className="text-xs font-semibold text-blue-900">Profil Organisasi</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl text-balance">
          Tentang {settings.organizationName}
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600">
          Berdiri sejak tahun 2016 atas prakarsa para analis laboratorium, operator lini steril, dan staf teknik farmasi guna membangun wadah representasi pekerja yang profesional, taat regulasi, dan bermartabat.
        </p>
      </div>

      {/* Sejarah Berdirinya Serikat Pekerja */}
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold text-slate-500">Jejak Historis</p>
          <h2 className="mt-1 text-2xl font-bold text-slate-900">Sejarah Berdirinya SPM Farmasi</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Perjalanan organisasi dari kelompok diskusi keselamatan kerja laboratorium hingga menjadi serikat pekerja resmi dengan keterwakilan penuh di 24 departemen perusahaan farmasi.
          </p>
        </div>

        <div className="lg:col-span-7 space-y-6">
          {[
            {
              year: '2016',
              title: 'Inisiasi Forum Keselamatan Pekerja Lab & Produksi',
              desc: 'Para pekerja dari unit QC, Production, dan Engineering membentuk forum komunikasi internal untuk menyusun standar perlindungan paparan pelarut organik dan shift malam.',
            },
            {
              year: '2018',
              title: 'Deklarasi & Pencatatan Resmi di Disnaker',
              desc: 'SPM Farmasi resmi dideklarasikan dalam Musyawarah Anggota I dan memperoleh bukti pencatatan organisasi pekerja sesuai UU No. 21 Tahun 2000.',
            },
            {
              year: '2021',
              title: 'Penandatanganan Perjanjian Kerja Bersama (PKB) Pertama',
              desc: 'Untuk pertama kalinya serikat pekerja menandatangani PKB yang menjamin tunjangan risiko bahan kimia aktif, skala upah transparan, dan komite P2K3 bersama.',
            },
            {
              year: '2024–2027',
              title: 'Transformasi Digital & Keterwakilan 24 Departemen',
              desc: 'Pengurus periode berjalan meluncurkan Sistem Informasi SPM terintegrasi yang melayani pengaduan advokasi, e-voting anggota, dan keterbukaan kas secara waktu nyata.',
            },
          ].map((item) => (
            <div key={item.year} className="flex gap-5 border-b border-slate-200 pb-6 last:border-b-0">
              <div className="w-24 shrink-0 font-mono text-sm font-bold text-blue-900 tabular-nums">
                {item.year}
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Visi, Misi & Tujuan Organisasi */}
      <section className="grid grid-cols-1 gap-8 rounded-xl border border-slate-200 bg-white p-8 lg:grid-cols-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Visi</h3>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Menjadi organisasi serikat pekerja sektor farmasi yang mandiri, demokratis, dan profesional dalam mewujudkan kesejahteraan serta perlindungan keselamatan kerja tertinggi bagi seluruh anggota.
          </p>
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Misi</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>01. Memperjuangkan peningkatan syarat kerja dalam Perjanjian Kerja Bersama.</li>
            <li>02. Mengawal kepatuhan K3 farmasi (APD, ventilasi B3, ergonomi shift).</li>
            <li>03. Memberikan pendampingan hukum dan advokasi bipartit tanpa biaya bagi anggota.</li>
          </ul>
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Tujuan Organisasi</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>01. Melindungi hak normatif dan martabat setiap pekerja lintas status kerja.</li>
            <li>02. Meningkatkan solidaritas sosial melalui dana santunan dan koperasi pekerja.</li>
            <li>03. Mendorong produktivitas dan mutu obat nasional melalui kemitraan industrial yang sehat.</li>
          </ul>
        </div>
      </section>

      {/* AD/ART Interactive Reader */}
      <section className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-blue-900">Konstitusi Organisasi</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">
              Anggaran Dasar dan Anggaran Rumah Tangga (AD/ART)
            </h2>
          </div>
          {publicDocuments[0] && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <FileText className="h-4 w-4 text-slate-400" />
              <span>{publicDocuments[0].version} · {publicDocuments[0].fileSize}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-1.5">
            {AD_ART_CHAPTERS.map((chap) => (
              <button
                key={chap.id}
                type="button"
                onClick={() => setSelectedChapter(chap.id)}
                className={`block w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                  selectedChapter === chap.id
                    ? 'border-blue-900 bg-blue-900 font-semibold text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {chap.title}
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-8">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
              <BookOpen className="h-4 w-4" />
              <span>Naskah Ringkas Konstitusi SPM</span>
            </div>
            <h3 className="mt-2 text-xl font-bold text-slate-900">{activeChapter.title}</h3>
            <p className="mt-4 font-serif text-base leading-relaxed text-slate-700">
              {activeChapter.content}
            </p>
          </div>
        </div>
      </section>

      {/* Program Kerja, Dasar Hukum & Hubungan Industrial */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900">Program Kerja Periode {settings.activePeriod}</h3>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>Finalisasi & ratifikasi PKB 2026–2028 bersama LKS Bipartit.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>Audit keselamatan bahan kimia B3 & ruang steril setiap semester.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>Sekolah advokasi bagi 24 koordinator dan perwakilan departemen.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>Transparansi laporan iuran & dana solidaritas berbasis digital.</span>
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-slate-900">
            <Scale className="h-4 w-4 text-blue-900" />
            <h3 className="text-base font-bold">Dasar Hukum Organisasi</h3>
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
            <li>· UUD 1945 Pasal 28 & Pasal 28E ayat (3) tentang kebebasan berserikat.</li>
            <li>· UU No. 21 Tahun 2000 tentang Serikat Pekerja / Serikat Buruh.</li>
            <li>· UU No. 13 Tahun 2003 jo. UU Cipta Kerja & PP No. 35 Tahun 2021.</li>
            <li>· UU No. 2 Tahun 2004 tentang Penyelesaian Perselisihan Hubungan Industrial.</li>
            <li>· Keputusan Pencatatan Disnaker Kabupaten Bekasi No. 560/118-SPM/2018.</li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900">Prinsip Hubungan Industrial</h3>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            SPM Farmasi menjunjung tinggi hubungan industrial Pancasila melalui Lembaga Kerja Sama (LKS) Bipartit yang aktif bersidang setiap bulan. Segala persoalan upah, shift kerja, dan K3 diutamakan selesai melalui musyawarah mufakat berbasis data sebelum menempuh mekanisme mediasi tripartit atau PHI.
          </p>
        </div>
      </section>

      {/* Dokumen Publik Organisasi */}
      {publicDocuments.length > 0 && (
        <section className="space-y-6">
          <div>
            <p className="text-xs font-semibold text-blue-900">Arsip Terbuka</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">Dokumen Publik Organisasi</h2>
            <p className="mt-1 text-sm text-slate-600">
              Dokumen resmi yang dibuka untuk publik sebagai bentuk transparansi tata kelola serikat.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {publicDocuments.map((doc) => {
              const safeUrl = doc.attachmentUrl ? safeHrefUrl(doc.attachmentUrl) : '#';
              return (
                <div key={doc.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-blue-900">{doc.category}</span>
                      <span className="font-mono tabular-nums">{doc.version} · {doc.fileSize}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{doc.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-600">{doc.summary}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
                    <span className="font-mono text-slate-500 tabular-nums">Diperbarui {doc.updatedAt}</span>
                    <div className="flex items-center gap-3">
                      {safeUrl !== '#' && (
                        <a
                          href={safeUrl}
                          download={/^https?:\/\//i.test(safeUrl) ? undefined : doc.attachmentName || `${doc.title}.pdf`}
                          target={/^https?:\/\//i.test(safeUrl) ? '_blank' : undefined}
                          rel={/^https?:\/\//i.test(safeUrl) ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Unduh
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="inline-flex items-center gap-1.5 font-semibold text-blue-900 hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Baca Ringkasan
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <p className="text-xs font-semibold text-blue-900">{previewDoc.category} · {previewDoc.version}</p>
                <h3 className="text-base font-bold text-slate-900">{previewDoc.title}</h3>
              </div>
              <button type="button" onClick={() => setPreviewDoc(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto p-6 space-y-4">
              <p className="text-sm text-slate-600">{previewDoc.summary}</p>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 font-serif text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                {previewDoc.contentPreview}
              </div>
              {previewDoc.attachmentUrl && safeHrefUrl(previewDoc.attachmentUrl) !== '#' && (
                <div className="flex justify-end">
                  <a
                    href={safeHrefUrl(previewDoc.attachmentUrl)}
                    download={/^https?:\/\//i.test(previewDoc.attachmentUrl) ? undefined : previewDoc.attachmentName || `${previewDoc.title}.pdf`}
                    target={/^https?:\/\//i.test(previewDoc.attachmentUrl) ? '_blank' : undefined}
                    rel={/^https?:\/\//i.test(previewDoc.attachmentUrl) ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh Lampiran
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
