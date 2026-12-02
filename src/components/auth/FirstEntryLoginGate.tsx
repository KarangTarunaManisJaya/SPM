import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Department, PublicPageKey, PublicUser, SystemSettings } from '../../types/spm';
import { api, setStoredToken } from '../../lib/api';
import { resolveBrandLogoUrl } from '../../lib/brandLogo';

interface FirstEntryLoginGateProps {
  settings: SystemSettings;
  departments: Department[];
  guestAllowedPages: PublicPageKey[];
  pageLabels: Record<PublicPageKey, string>;
  onAuthSuccess: (user: PublicUser) => void;
  onContinueAsGuest: () => void;
}

export const FirstEntryLoginGate: React.FC<FirstEntryLoginGateProps> = ({
  settings,
  departments,
  guestAllowedPages,
  pageLabels,
  onAuthSuccess,
  onContinueAsGuest,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [name, setName] = useState('');
  const [nik, setNik] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState(
    departments.find((d) => d.active)?.id || departments[0]?.id || 'dept-3'
  );
  const [positionTitle, setPositionTitle] = useState('');
  const [shift, setShift] = useState<
    'Shift 1 (Pagi)' | 'Shift 2 (Siang)' | 'Shift 3 (Malam)' | 'Non-Shift (Office)'
  >('Shift 1 (Pagi)');
  const [phone, setPhone] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [settings.logoUrl]);

  useEffect(() => {
    const activeDepts = departments.filter((d) => d.active);
    const pool = activeDepts.length > 0 ? activeDepts : departments;
    if (pool.length > 0 && (!departmentId || !pool.some((d) => d.id === departmentId))) {
      setDepartmentId(pool[0].id);
    }
  }, [departments, departmentId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login(identifier, password);
        setStoredToken(res.token);
        onAuthSuccess(res.user);
      } else {
        const res = await api.register({
          name,
          nik,
          email,
          password,
          departmentId,
          positionTitle,
          shift,
          phone,
        });
        setStoredToken(res.token);
        onAuthSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  const allPages: PublicPageKey[] = [
    'beranda',
    'tentang',
    'struktur',
    'departemen',
    'berita',
    'agenda',
    'ketenagakerjaan',
    'kontak',
  ];
  const restrictedPages = allPages.filter((p) => !guestAllowedPages.includes(p));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Minimal Top Brand Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            {!logoError ? (
              <img
                src={resolveBrandLogoUrl(settings.logoUrl)}
                alt={`Logo ${settings.shortName}`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-9 w-9 shrink-0 rounded-md object-contain"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-900 text-xs font-bold text-white">
                SPM
              </div>
            )}
            <span className="text-lg font-bold tracking-tight text-slate-900">
              {settings.shortName}
            </span>
          </div>

          <button
            type="button"
            onClick={onContinueAsGuest}
            className="text-xs font-semibold text-slate-600 hover:text-blue-900 transition-colors whitespace-nowrap shrink-0"
          >
            Masuk sebagai Tamu &rarr;
          </button>
        </div>
      </header>

      {/* Main Split Gate */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-10 lg:py-14">
        <div className="grid w-full grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          {/* Left Column: Access Policy & Role Overview */}
          <div className="flex flex-col justify-between lg:col-span-6 py-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-blue-900">
                SPM PT Nulab · {settings.organizationName} · Periode {settings.activePeriod}
              </p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl text-balance leading-[1.15]">
                Portal Resmi SPM PT Nulab &amp; Layanan Anggota
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                Portal informasi Serikat Pekerja Mandiri PT Nulab ({settings.shortName}). Anggota terdaftar dapat masuk untuk mengakses layanan internal, KTA Digital, pengaduan, dan e-voting, atau lanjutkan sebagai <strong>Tamu</strong> untuk melihat halaman publik.
              </p>

              {/* Access Matrix (Flat hairline list, no nested cards or pill badges) */}
              <div className="mt-8 border-t border-slate-200 divide-y divide-slate-200">
                <div className="py-4 flex items-start gap-3.5">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>Tamu (Tanpa Login)</span>
                      <span className="text-xs font-normal text-slate-500">
                        · {guestAllowedPages.length} dari {allPages.length} halaman publik terbuka
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Hanya dapat membuka halaman yang diizinkan:{' '}
                      <span className="font-medium text-slate-800">
                        {guestAllowedPages.map((p) => pageLabels[p]).join(', ')}
                      </span>
                      .
                    </p>
                    {restrictedPages.length > 0 && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <Lock className="h-3 w-3 shrink-0 text-slate-400" />
                        <span>
                          Terkunci untuk tamu: {restrictedPages.map((p) => pageLabels[p]).join(', ')}, serta Portal Anggota.
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3.5">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-900" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>Anggota SPM Terdaftar</span>
                      <span className="text-xs font-normal text-slate-500">· Akses Portal Anggota</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Membuka seluruh informasi departemen &amp; ketenagakerjaan, KTA Digital PDF, status iuran, pengaduan rahasia, aspirasi, dan E-Voting.
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-900" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>Pengurus &amp; Administrator</span>
                      <span className="text-xs font-normal text-slate-500">· Akses Terbatas Otoritas</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Panel verifikasi QR KTA Digital via kamera, manajemen anggota &amp; pengaduan, pengaturan akses tamu, serta pencatatan log login user.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
              <span>Sekretariat: {settings.officialEmail}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span className="tabular-nums">{settings.officialPhone}</span>
            </div>
          </div>

          {/* Right Column: Login & Guest Card */}
          <div className="lg:col-span-6 flex items-center">
            <div className="w-full rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {mode === 'login' ? 'Masuk ke Website SPM' : 'Registrasi Anggota Baru'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {mode === 'login'
                      ? 'Masukkan kredensial akun Anda atau lanjutkan tanpa login sebagai Tamu.'
                      : 'Lengkapi data kepegawaian untuk mengaktifkan keanggotaan SPM.'}
                  </p>
                </div>
              </div>

              {/* Segmented Toggle */}
              <div className="mt-5 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Login Akun
                </button>
                <button
                  type="button"
                  disabled={!settings.registrationOpen}
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  } disabled:opacity-50`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Daftar Anggota
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {error}
                  </div>
                )}

                {mode === 'login' ? (
                  <>
                    <div>
                      <label
                        htmlFor="gate-identifier"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        Username / Email / NIK / Nomor KTA
                      </label>
                      <input
                        id="gate-identifier"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="Masukkan username, email, NIK, atau nomor KTA"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-900 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="gate-password"
                        className="mb-1.5 block text-xs font-medium text-slate-700"
                      >
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <input
                          id="gate-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className="w-full rounded-lg border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-900 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="max-h-[44vh] space-y-3 overflow-y-auto pr-1">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Nama Lengkap
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Nama sesuai ID"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          NIK Karyawan
                        </label>
                        <input
                          type="text"
                          required
                          value={nik}
                          onChange={(e) => setNik(e.target.value)}
                          placeholder="1002xxxx"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Departemen
                      </label>
                      <select
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                      >
                        {departments
                          .filter((d) => d.active)
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Jabatan / Unit
                        </label>
                        <input
                          type="text"
                          value={positionTitle}
                          onChange={(e) => setPositionTitle(e.target.value)}
                          placeholder="Operator / Analis"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Shift Kerja
                        </label>
                        <select
                          value={shift}
                          onChange={(e) => setShift(e.target.value as typeof shift)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                        >
                          <option value="Shift 1 (Pagi)">Shift 1 (Pagi)</option>
                          <option value="Shift 2 (Siang)">Shift 2 (Siang)</option>
                          <option value="Shift 3 (Malam)">Shift 3 (Malam)</option>
                          <option value="Non-Shift (Office)">Non-Shift (Office)</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Email Aktif
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          No. WhatsApp
                        </label>
                        <input
                          type="text"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="0812-xxxx-xxxx"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Buat Kata Sandi
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-10 text-sm focus:border-blue-900 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60 whitespace-nowrap"
                >
                  {loading
                    ? 'Memverifikasi...'
                    : mode === 'login'
                      ? 'Masuk dengan Akun'
                      : 'Daftar & Aktifkan Keanggotaan'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {/* Guest Entry Option */}
              <div className="mt-6 border-t border-slate-200 pt-5">
                <div className="flex flex-col gap-3">
                  <p className="text-xs leading-relaxed text-slate-500">
                    Tidak memiliki akun login? Anda tetap dapat masuk sebagai <strong className="text-slate-700">Tamu</strong> dengan akses terbatas ({guestAllowedPages.map((p) => pageLabels[p]).join(', ')}). Setiap aktivitas login pengguna tercatat dalam log keamanan sistem.
                  </p>
                  <button
                    type="button"
                    onClick={onContinueAsGuest}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 hover:border-slate-400 whitespace-nowrap"
                  >
                    Lanjutkan Tanpa Login (Masuk sebagai Tamu)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-6 py-4 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {settings.organizationName}</p>
          <p>Akses Tamu dibatasi sesuai kebijakan Administrator SPM Farmasi</p>
        </div>
      </footer>
    </div>
  );
};
