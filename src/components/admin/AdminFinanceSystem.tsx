import React, { useEffect, useState } from 'react';
import { AdminOverviewResponse, api } from '../../lib/api';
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
  const [period, setPeriod] = useState(data.settings.activePeriod);
  const [duesAmt, setDuesAmt] = useState(data.settings.monthlyDuesAmount);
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
    setPeriod(data.settings.activePeriod);
    setDuesAmt(data.settings.monthlyDuesAmount);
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
    const handleSaveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setSavedMsg('');
      setErrorMsg('');
      try {
        await api.adminUpdateSettings({
          organizationName: orgName,
          activePeriod: period,
          monthlyDuesAmount: Number(duesAmt),
          secretariatAddress: address,
          officialEmail: email,
          officialPhone: phone,
          registrationOpen: regOpen,
          chairmanWelcomeQuote: quote,
          guestAllowedPages: guestPages,
        });
        setSavedMsg('Pengaturan sistem & hak akses tamu berhasil diperbarui.');
        await onRefresh();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui pengaturan sistem.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pengaturan Sistem Organisasi</h1>
          <p className="text-sm text-slate-500">
            Konfigurasi identitas serikat pekerja, nominal iuran standar, kontak resmi, serta halaman yang boleh dilihat oleh pengunjung Tamu.
          </p>
        </div>

        {currentUser.role !== 'admin' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
            Hanya akun dengan hak akses <strong>Administrator</strong> yang dapat mengubah pengaturan sistem inti.
          </div>
        ) : (
          <form onSubmit={handleSaveSettings} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
            {savedMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                {savedMsg}
              </div>
            )}
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nama Resmi Organisasi</label>
                <input type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Periode Kepengurusan Aktif</label>
                <input type="text" value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Iuran Bulanan Standar (Rp)</label>
                <input type="number" value={duesAmt} onChange={(e) => setDuesAmt(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Email Resmi</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nomor Kontak Resmi</label>
                <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Alamat Sekretariat</label>
              <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Kutipan Sambutan Ketua</label>
              <textarea rows={3} value={quote} onChange={(e) => setQuote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div className="border-t border-slate-200 pt-5">
              <h2 className="text-sm font-bold text-slate-900">Halaman Publik yang Diizinkan untuk Tamu (Belum Login)</h2>
              <p className="mt-1 text-xs text-slate-500">
                Semua anggota SPM wajib login terlebih dahulu. Pengunjung yang tidak login berstatus Tamu dan hanya dapat membuka halaman yang dicentang di bawah ini.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
              <input type="checkbox" checked={regOpen} onChange={(e) => setRegOpen(e.target.checked)} />
              Buka Pendaftaran Anggota Baru Mandiri di Website
            </label>
            <button type="submit" disabled={busy} className="rounded-lg bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60">
              {busy ? 'Menyimpan...' : 'Simpan Pengaturan Sistem'}
            </button>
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
