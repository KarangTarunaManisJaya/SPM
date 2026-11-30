import React, { useEffect, useState } from 'react';
import { Building2, ImagePlus, Mail, RotateCcw, ShieldCheck, Upload, Wallet } from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { DEFAULT_BRAND_LOGO_URL, resolveBrandLogoUrl } from '../../lib/brandLogo';
import { PublicPageKey, PublicUser } from '../../types/spm';

interface AdminFinanceSystemProps {
  mode: 'keuangan' | 'pengaturan' | 'log';
  currentUser: PublicUser;
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

const GUEST_PAGE_OPTIONS: { key: PublicPageKey; label: string; desc: string }[] = [
  { key: 'beranda', label: 'Beranda (Wajib Terbuka)', desc: 'Halaman utama profil singkat & tombol login anggota.' },
  { key: 'tentang', label: 'Tentang SPM', desc: 'Sejarah, visi misi, AD/ART, dan dasar hukum organisasi.' },
  { key: 'struktur', label: 'Struktur Organisasi', desc: 'Susunan pengurus, foto, jabatan, dan masa bakti.' },
  { key: 'departemen', label: 'Departemen', desc: 'Daftar 24 departemen, koordinator, dan aspirasi.' },
  { key: 'berita', label: 'Berita dan Informasi', desc: 'Berita organisasi, dokumentasi, dan hasil perundingan.' },
  { key: 'agenda', label: 'Agenda Kegiatan', desc: 'Jadwal rapat, pelatihan, dan kalender kegiatan.' },
  { key: 'ketenagakerjaan', label: 'Informasi Ketenagakerjaan', desc: 'Edukasi pekerja, PKB, dan regulasi hubungan industrial.' },
  { key: 'kontak', label: 'Kontak dan Hubungi Kami', desc: 'Alamat sekretariat, email resmi, dan formulir pesan.' },
];

export const AdminFinanceSystem: React.FC<AdminFinanceSystemProps> = ({
  mode,
  currentUser,
  data,
  onRefresh,
}) => {
  // Finance state
  const [finType, setFinType] = useState<'pemasukan' | 'pengeluaran'>('pemasukan');
  const [finCat, setFinCat] = useState('Iuran Anggota Payroll');
  const [finDesc, setFinDesc] = useState('');
  const [finAmount, setFinAmount] = useState('');
  const [finDate, setFinDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Settings state
  const [orgName, setOrgName] = useState(data.settings.organizationName);
  const [shortName, setShortName] = useState(data.settings.shortName);
  const [companySector, setCompanySector] = useState(data.settings.companySector);
  const [period, setPeriod] = useState(data.settings.activePeriod);
  const [chairmanName, setChairmanName] = useState(data.settings.chairmanName);
  const [logoUrl, setLogoUrl] = useState(data.settings.logoUrl || DEFAULT_BRAND_LOGO_URL);
  const [logoPreviewError, setLogoPreviewError] = useState(false);
  const [duesAmt, setDuesAmt] = useState(data.settings.monthlyDuesAmount);
  const [growthTarget, setGrowthTarget] = useState(data.settings.monthlyMemberGrowthTarget ?? 20);
  const [address, setAddress] = useState(data.settings.secretariatAddress);
  const [email, setEmail] = useState(data.settings.officialEmail);
  const [phone, setPhone] = useState(data.settings.officialPhone);
  const [regOpen, setRegOpen] = useState(data.settings.registrationOpen);
  const [quote, setQuote] = useState(data.settings.chairmanWelcomeQuote);
  const [guestPages, setGuestPages] = useState<PublicPageKey[]>(
    data.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak']
  );

  // Log view state
  const [logTab, setLogTab] = useState<'login' | 'audit'>('login');
  const [loginFilterStatus, setLoginFilterStatus] = useState<'Semua' | 'Berhasil' | 'Gagal'>('Semua');
  const [loginSearch, setLoginSearch] = useState('');

  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setOrgName(data.settings.organizationName);
    setShortName(data.settings.shortName);
    setCompanySector(data.settings.companySector);
    setPeriod(data.settings.activePeriod);
    setChairmanName(data.settings.chairmanName);
    setLogoUrl(data.settings.logoUrl || DEFAULT_BRAND_LOGO_URL);
    setLogoPreviewError(false);
    setDuesAmt(data.settings.monthlyDuesAmount);
    setGrowthTarget(data.settings.monthlyMemberGrowthTarget ?? 20);
    setAddress(data.settings.secretariatAddress);
    setEmail(data.settings.officialEmail);
    setPhone(data.settings.officialPhone);
    setRegOpen(data.settings.registrationOpen);
    setQuote(data.settings.chairmanWelcomeQuote);
    setGuestPages(data.settings.guestAllowedPages || ['beranda', 'tentang', 'berita', 'kontak']);
  }, [data.settings]);

  useEffect(() => {
    setSavedMsg('');
    setErrorMsg('');
  }, [mode]);

  const toggleGuestPage = (key: PublicPageKey) => {
    if (key === 'beranda') return;
    setGuestPages((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setErrorMsg('Format logo harus PNG, JPG/JPEG, WebP, atau GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran file logo maksimal 5 MB sebelum kompresi.');
      return;
    }

    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        setErrorMsg('Gagal membaca file logo.');
        return;
      }

      // Preserve animated/native GIF if within safe size, otherwise resize/normalize PNG/JPEG
      if (file.type === 'image/gif' && rawDataUrl.length <= 1_800_000) {
        setLogoUrl(rawDataUrl);
        setLogoPreviewError(false);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
        const width = Math.max(1, Math.round((img.width || maxSide) * scale));
        const height = Math.max(1, Math.round((img.height || maxSide) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          if (rawDataUrl.length <= 1_800_000) {
            setLogoUrl(rawDataUrl);
            setLogoPreviewError(false);
          } else {
            setErrorMsg('Ukuran gambar terlalu besar untuk disimpan.');
          }
          return;
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Keep PNG or JPEG output so jsPDF (KTA PDF) renders custom logos cleanly
        const targetMime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        let optimized = canvas.toDataURL(targetMime, 0.9);
        if (optimized.length > 1_800_000) {
          optimized = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (optimized.length > 1_800_000) {
          setErrorMsg('Hasil kompresi logo masih melebihi batas 1.5 MB. Gunakan gambar beresolusi lebih kecil.');
          return;
        }
        setLogoUrl(optimized);
        setLogoPreviewError(false);
      };
      img.onerror = () => {
        setErrorMsg('File gambar tidak dapat diproses sebagai logo.');
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => {
      setErrorMsg('Gagal membaca file gambar logo.');
    };
    reader.readAsDataURL(file);
  };

  if (mode === 'keuangan') {
    const totalIncome = data.financeEntries
      .filter((f) => f.type === 'pemasukan')
      .reduce((s, f) => s + f.amount, 0);
    const totalExpense = data.financeEntries
      .filter((f) => f.type === 'pengeluaran')
      .reduce((s, f) => s + f.amount, 0);
    const balance = totalIncome - totalExpense;

    const handleAddFinance = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setErrorMsg('');
      setSavedMsg('');
      try {
        await api.adminCreateFinance({
          date: finDate,
          type: finType,
          category: finCat,
          description: finDesc,
          amount: Number(finAmount),
        });
        setFinDesc('');
        setFinAmount('');
        setSavedMsg('Transaksi kas berhasil dicatat.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal mencatat transaksi keuangan.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Keuangan & Kas Serikat</h1>
          <p className="text-sm text-slate-500">
            Buku kas pemasukan iuran anggota, penyaluran dana solidaritas sosial, dan operasional sekretariat.
          </p>
        </div>

        {savedMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {savedMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3">
          <div className="p-5">
            <p className="text-xs text-slate-500">Total Pemasukan</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              Rp {totalIncome.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-500">Total Pengeluaran</p>
            <p className="mt-1 font-mono text-2xl font-bold text-red-700 tabular-nums">
              Rp {totalExpense.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-slate-500">Saldo Kas Bersih</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              Rp {balance.toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form onSubmit={handleAddFinance} className="lg:col-span-4 space-y-3 rounded-xl border border-slate-200 bg-white p-6 self-start">
            <h2 className="text-base font-bold text-slate-900">Catat Transaksi Kas</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setFinType('pemasukan'); setFinCat('Iuran Anggota Payroll'); }}
                className={`rounded-lg border py-2 text-xs font-semibold ${
                  finType === 'pemasukan' ? 'border-emerald-700 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600'
                }`}
              >
                Pemasukan
              </button>
              <button
                type="button"
                onClick={() => { setFinType('pengeluaran'); setFinCat('Dana Solidaritas Sosial'); }}
                className={`rounded-lg border py-2 text-xs font-semibold ${
                  finType === 'pengeluaran' ? 'border-red-700 bg-red-50 text-red-800' : 'border-slate-200 text-slate-600'
                }`}
              >
                Pengeluaran
              </button>
            </div>
            <input type="date" value={finDate} onChange={(e) => setFinDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input type="text" required value={finCat} onChange={(e) => setFinCat(e.target.value)} placeholder="Kategori Pos Anggaran" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input type="number" required min={1000} value={finAmount} onChange={(e) => setFinAmount(e.target.value)} placeholder="Nominal (Rp)" className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
            <textarea rows={3} required value={finDesc} onChange={(e) => setFinDesc(e.target.value)} placeholder="Uraian transaksi..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-900 py-2.5 text-sm font-semibold text-white">
              Simpan Transaksi
            </button>
          </form>

          <div className="lg:col-span-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Keterangan & Kategori</th>
                  <th className="px-4 py-3">Pencatat</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.financeEntries.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">{f.date}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{f.category}</p>
                      <p className="text-xs text-slate-600">{f.description}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{f.recordedBy}</td>
                    <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                      f.type === 'pemasukan' ? 'text-emerald-700' : 'text-red-700'
                    }`}>
                      {f.type === 'pemasukan' ? '+' : '-'} Rp {f.amount.toLocaleString('id-ID')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'pengaturan') {
    const mediaPhotos = (data.mediaAssets || []).filter((item) => item.kind === 'photo');
    const resolvedPreviewUrl = resolveBrandLogoUrl(logoUrl);
    const isCustomLogo =
      logoUrl.trim() !== '' && logoUrl.trim() !== DEFAULT_BRAND_LOGO_URL;

    const handleSaveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setSavedMsg('');
      setErrorMsg('');
      try {
        await api.adminUpdateSettings({
          organizationName: orgName,
          shortName,
          logoUrl: logoUrl.trim() || DEFAULT_BRAND_LOGO_URL,
          companySector,
          activePeriod: period,
          chairmanName,
          chairmanWelcomeQuote: quote,
          monthlyDuesAmount: Number(duesAmt),
          monthlyMemberGrowthTarget: Number(growthTarget),
          secretariatAddress: address,
          officialEmail: email,
          officialPhone: phone,
          registrationOpen: regOpen,
          guestAllowedPages: guestPages,
        });
        setSavedMsg('Pengaturan sistem, logo organisasi, & hak akses tamu berhasil diperbarui.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui pengaturan sistem.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pengaturan Sistem Organisasi</h1>
          <p className="text-sm text-slate-500">
            Kelola logo resmi serikat, identitas & kepengurusan, nominal iuran, target pertumbuhan anggota, kontak sekretariat, serta hak akses pengunjung Tamu.
          </p>
        </div>

        {currentUser.role !== 'admin' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
            Hanya akun dengan hak akses <strong>Administrator</strong> yang dapat mengubah pengaturan sistem inti.
          </div>
        ) : (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            {savedMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                {savedMsg}
              </div>
            )}
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {/* 1. Logo & Identitas Visual */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-900">
                    <ImagePlus className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Logo & Identitas Visual Organisasi</h2>
                    <p className="text-xs text-slate-500">
                      Ditampilkan otomatis pada header website, halaman login, sidebar portal, favicon browser, dan KTA Digital PDF.
                    </p>
                  </div>
                </div>
                {isCustomLogo && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrl(DEFAULT_BRAND_LOGO_URL);
                      setLogoPreviewError(false);
                    }}
                    className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Logo Default
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 sm:items-start">
                <div className="sm:col-span-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center">
                  <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white p-1.5 shadow-xs">
                    {logoPreviewError ? (
                      <span className="text-xs font-bold text-blue-900">{shortName || 'SPM'}</span>
                    ) : (
                      <img
                        src={resolvedPreviewUrl}
                        alt={`Pratinjau Logo ${shortName || 'Organisasi'}`}
                        onError={() => setLogoPreviewError(true)}
                        className="h-full w-full rounded-full object-contain"
                      />
                    )}
                  </div>
                  <p className="mt-3 text-xs font-semibold text-slate-800">{shortName || 'SPM Farmasi'}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Pratinjau langsung logo aktif
                  </p>
                </div>

                <div className="sm:col-span-8 space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-950">
                      <Upload className="h-3.5 w-3.5" />
                      Unggah File Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleLogoFileUpload}
                        className="hidden"
                      />
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Format PNG/JPG/WebP/GIF (otomatis dioptimalkan ke ukuran ideal).
                    </span>
                  </div>

                  {mediaPhotos.length > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Atau Pilih dari Galeri Media Organisasi
                      </label>
                      <select
                        value={mediaPhotos.some((m) => m.url === logoUrl) ? logoUrl : ''}
                        onChange={(e) => {
                          if (e.target.value) {
                            setLogoUrl(e.target.value);
                            setLogoPreviewError(false);
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                      >
                        <option value="">-- Pilih aset gambar dari Galeri Media --</option>
                        {mediaPhotos.map((asset) => (
                          <option key={asset.id} value={asset.url}>
                            {asset.caption ? `${asset.name} (${asset.caption})` : asset.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      URL / Path Logo Kustom
                    </label>
                    <input
                      type="text"
                      value={logoUrl}
                      onChange={(e) => {
                        setLogoUrl(e.target.value);
                        setLogoPreviewError(false);
                      }}
                      placeholder="/assets/aistudio/srm_b437dc58.jpg atau https://..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-900 focus:outline-hidden"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Kosongkan atau klik Reset Logo Default untuk kembali menggunakan lambang resmi SPM awal.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Identitas & Kepengurusan Organisasi */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Identitas & Kepengurusan Organisasi</h2>
                  <p className="text-xs text-slate-500">
                    Nama resmi, singkatan merek, sektor industri, periode jabatan, dan sambutan pimpinan.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Resmi Organisasi</label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Singkat / Brand Header</label>
                  <input
                    type="text"
                    required
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    placeholder="Contoh: SPM Farmasi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Sektor / Perusahaan</label>
                  <input
                    type="text"
                    required
                    value={companySector}
                    onChange={(e) => setCompanySector(e.target.value)}
                    placeholder="Contoh: PT Nulab Pharmaceutical Indonesia"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Periode Kepengurusan Aktif</label>
                  <input
                    type="text"
                    required
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    placeholder="Contoh: 2024–2027"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Ketua Umum</label>
                  <input
                    type="text"
                    required
                    value={chairmanName}
                    onChange={(e) => setChairmanName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kutipan Sambutan Ketua</label>
                <textarea
                  rows={3}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </section>

            {/* 3. Iuran, Target & Pendaftaran */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Iuran, Target Pertumbuhan & Pendaftaran</h2>
                  <p className="text-xs text-slate-500">
                    Parameter standar iuran payroll bulanan, target rekrutmen bulanan, dan status registrasi mandiri.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Iuran Bulanan Standar (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={duesAmt}
                    onChange={(e) => setDuesAmt(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Target Pertumbuhan Anggota / Bulan
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={growthTarget}
                    onChange={(e) => setGrowthTarget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Digunakan sebagai tolok ukur pencapaian anggota baru pada grafik dashboard admin.
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regOpen}
                  onChange={(e) => setRegOpen(e.target.checked)}
                />
                Buka Pendaftaran Anggota Baru Mandiri di Website (Form Daftar Akun)
              </label>
            </section>

            {/* 4. Kontak & Sekretariat Resmi */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Mail className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Kontak & Alamat Sekretariat Resmi</h2>
                  <p className="text-xs text-slate-500">
                    Informasi saluran advokasi, email resmi, dan lokasi sekretariat yang tampil di website publik & footer.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email Resmi Sekretariat</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nomor Telepon / WA Advokasi</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Alamat Lengkap Sekretariat</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </section>

            {/* 5. Hak Akses Tamu */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Halaman Publik yang Diizinkan untuk Tamu (Belum Login)</h2>
                  <p className="text-xs text-slate-500">
                    Pengunjung yang masuk tanpa login berstatus Tamu dan hanya dapat membuka halaman yang dicentang di bawah ini.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {GUEST_PAGE_OPTIONS.map((opt) => {
                  const checked = guestPages.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs transition-colors ${
                        checked ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-white'
                      } ${opt.key === 'beranda' ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer hover:border-slate-300'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={opt.key === 'beranda'}
                        onChange={() => toggleGuestPage(opt.key)}
                        className="mt-0.5"
                      />
                      <div>
                        <p className="font-semibold text-slate-900">{opt.label}</p>
                        <p className="mt-0.5 text-slate-500">{opt.desc}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                {busy ? 'Menyimpan...' : 'Simpan Pengaturan Sistem'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // LOG AKTIVITAS & LOG LOGIN USER
  const loginLogs = data.loginLogs || [];
  const q = loginSearch.trim().toLowerCase();
  const filteredLoginLogs = loginLogs.filter((l) => {
    const matchStatus = loginFilterStatus === 'Semua' || l.status === loginFilterStatus;
    const matchQuery =
      !q ||
      l.identifier.toLowerCase().includes(q) ||
      l.name.toLowerCase().includes(q) ||
      l.memberId.toLowerCase().includes(q) ||
      l.ipAddress.toLowerCase().includes(q) ||
      l.reason.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Log Aktivitas & Riwayat Login User</h1>
          <p className="text-sm text-slate-500">
            Catatan lengkap seluruh percobaan login, logout, serta jejak audit perubahan data sistem SPM.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setLogTab('login')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              logTab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Log Login User ({loginLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setLogTab('audit')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              logTab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Log Aktivitas Sistem ({data.auditLogs.length})
          </button>
        </div>
      </div>

      {logTab === 'login' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1.5">
              {(['Semua', 'Berhasil', 'Gagal'] as const).map((statusOpt) => (
                <button
                  key={statusOpt}
                  type="button"
                  onClick={() => setLoginFilterStatus(statusOpt)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    loginFilterStatus === statusOpt
                      ? 'border-blue-900 bg-blue-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {statusOpt}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={loginSearch}
              onChange={(e) => setLoginSearch(e.target.value)}
              placeholder="Cari username, nama, KTA, atau IP..."
              className="w-full sm:w-72 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Identitas Login</th>
                  <th className="px-4 py-3">Pengguna & Peran</th>
                  <th className="px-4 py-3">Aktivitas</th>
                  <th className="px-4 py-3">Status & Keterangan</th>
                  <th className="px-4 py-3">IP & Perangkat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLoginLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      Tidak ada log login yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredLoginLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800">{log.identifier}</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-900">{log.name}</p>
                        <p className="text-slate-500">
                          {log.memberId} · {log.role}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700">{log.event}</td>
                      <td className="px-4 py-3 text-xs">
                        <p
                          className={`font-semibold ${
                            log.status === 'Berhasil' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {log.status}
                        </p>
                        <p className="text-slate-500">{log.reason}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-mono text-slate-700 tabular-nums">{log.ipAddress}</p>
                        <p className="max-w-48 truncate text-slate-400" title={log.userAgent}>
                          {log.userAgent}
                        </p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Aktor</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Objek Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">{log.timestamp}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-semibold text-slate-900">{log.actorName}</span>
                    <span className="text-slate-500"> · {log.actorRole}</span>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-blue-900">{log.action}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">{log.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
