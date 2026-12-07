import React, { useEffect, useState } from 'react';
import { X, Lock, UserPlus, ArrowRight, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { Department, PublicUser } from '../types/spm';
import { api, setStoredToken } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  departments: Department[];
  registrationOpen: boolean;
  onSuccess: (user: PublicUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  departments,
  registrationOpen,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regUsernameTouched, setRegUsernameTouched] = useState(false);
  const [nik, setNik] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState(
    departments.find((d) => d.active)?.id || departments[0]?.id || ''
  );
  const [positionTitle, setPositionTitle] = useState('');
  const [shift, setShift] = useState<'Shift 1 (Pagi)' | 'Shift 2 (Siang)' | 'Shift 3 (Malam)' | 'Non-Shift (Office)'>('Shift 1 (Pagi)');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [registrationNotice, setRegistrationNotice] = useState<{
    name: string;
    username: string;
    memberId: string;
  } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [bootstrapPassword, setBootstrapPassword] = useState('');
  const [bootstrapConfirm, setBootstrapConfirm] = useState('');

  useEffect(() => {
    const activeDepts = departments.filter((d) => d.active);
    const pool = activeDepts.length > 0 ? activeDepts : departments;
    if (pool.length > 0 && (!departmentId || !pool.some((d) => d.id === departmentId))) {
      setDepartmentId(pool[0].id);
    }
  }, [departments, departmentId]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    api
      .getBootstrapStatus()
      .then((res) => {
        if (active) setNeedsAdminSetup(Boolean(res.needsAdminSetup));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleNameChange = (value: string) => {
    setName(value);
    if (!regUsernameTouched) {
      const slug = value
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .join('.')
        .slice(0, 24);
      setRegUsername(slug);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRegistrationNotice(null);

    if (needsAdminSetup) {
      if (bootstrapPassword.length < 8 || bootstrapPassword.length > 128) {
        setError('Kata sandi administrator harus terdiri dari 8 hingga 128 karakter.');
        return;
      }
      if (bootstrapPassword !== bootstrapConfirm) {
        setError('Konfirmasi kata sandi administrator tidak cocok.');
        return;
      }
      setLoading(true);
      try {
        const res = await api.bootstrapAdmin(bootstrapPassword);
        setStoredToken(res.token);
        onSuccess(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengaktifkan kata sandi administrator.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'login') {
      const cleanUsername = username.trim();
      if (!cleanUsername || !password) {
        setError('Username dan kata sandi wajib diisi sesuai data Manajemen Anggota.');
        return;
      }
      setLoading(true);
      try {
        const res = await api.login(cleanUsername, password);
        setStoredToken(res.token);
        onSuccess(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanRegUsername = regUsername.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (cleanRegUsername.length < 3) {
      setError('Username wajib diisi minimal 3 karakter (huruf, angka, titik, underscore, atau strip).');
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setError('Kata sandi pendaftaran minimal 8 karakter.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.register({
        name,
        nik,
        username: cleanRegUsername,
        email,
        password,
        departmentId,
        positionTitle,
        shift,
        phone,
      });
      if (res.pendingApproval || !res.token) {
        setRegistrationNotice({
          name: res.user.name,
          username: res.user.username || cleanRegUsername,
          memberId: res.user.memberId,
        });
        setUsername(res.user.username || cleanRegUsername);
        setName('');
        setRegUsername('');
        setRegUsernameTouched(false);
        setNik('');
        setEmail('');
        setPositionTitle('');
        setPhone('');
        setPassword('');
        setMode('login');
        return;
      }
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {needsAdminSetup
                ? 'Aktivasi Administrator Awal'
                : mode === 'login'
                  ? 'Masuk Portal Anggota SPM'
                  : 'Pendaftaran Anggota Baru'}
            </h2>
            <p className="text-xs text-slate-500">
              {needsAdminSetup
                ? 'Tetapkan kata sandi Administrator pertama kali (minimal 8 karakter)'
                : 'Gunakan Username dan Kata Sandi aktif dari Manajemen Anggota'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!needsAdminSetup && (
          <div className="px-6 pt-4">
            <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Login Anggota
              </button>
              <button
                type="button"
                disabled={!registrationOpen}
                onClick={() => { setMode('register'); setError(''); setRegistrationNotice(null); }}
                className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                } disabled:opacity-50`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Daftar Baru
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {registrationNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-900">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <p className="leading-relaxed">
                  Permintaan keanggotaan <strong>{registrationNotice.name}</strong> (
                  <span className="font-mono">@{registrationNotice.username}</span> ·{' '}
                  <span className="font-mono">{registrationNotice.memberId}</span>) berhasil disimpan dan menunggu persetujuan Pengurus SPM.
                </p>
              </div>
            </div>
          )}

          {needsAdminSetup ? (
            <>
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs leading-relaxed text-blue-950">
                Username Administrator: <strong className="font-mono">@administrator</strong>. Buat kata sandi minimal 8 karakter untuk mengaktifkan sistem.
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Kata Sandi Administrator Baru
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={bootstrapPassword}
                    onChange={(e) => setBootstrapPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 focus:border-blue-900 focus:outline-hidden"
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
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Konfirmasi Kata Sandi Administrator
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={bootstrapConfirm}
                  onChange={(e) => setBootstrapConfirm(e.target.value)}
                  placeholder="Ulangi kata sandi administrator"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </>
          ) : mode === 'login' ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Username
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username sesuai Manajemen Anggota"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm text-slate-900 focus:border-blue-900 focus:outline-hidden"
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

              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                Akses masuk program wajib sesuai username, kata sandi, dan status aktif pada Manajemen Anggota. Hak akses dibedakan berdasarkan peran (Anggota, Pengurus, Administrator).
              </p>
            </>
          ) : (
            <div className="max-h-[56vh] space-y-3 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Nama sesuai ID"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">NIK Karyawan</label>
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
                <label className="mb-1 block text-xs font-medium text-slate-700">Username Login</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={regUsername}
                  onChange={(e) => {
                    setRegUsername(e.target.value);
                    setRegUsernameTouched(true);
                  }}
                  placeholder="contoh: budi.santoso (min. 3 karakter)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Departemen</label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  {departments.filter((d) => d.active).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Jabatan / Unit</label>
                  <input
                    type="text"
                    value={positionTitle}
                    onChange={(e) => setPositionTitle(e.target.value)}
                    placeholder="Operator / Analis"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Shift Kerja</label>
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email Aktif</label>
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
                  <label className="mb-1 block text-xs font-medium text-slate-700">No. WhatsApp</label>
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
                <label className="mb-1 block text-xs font-medium text-slate-700">Buat Kata Sandi</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-900">
                Pendaftaran menyimpan permintaan menjadi anggota. Pengurus SPM yang akan menentukan diterima atau tidaknya pengajuan Anda sebelum akun dapat login.
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60"
          >
            {loading
              ? needsAdminSetup
                ? 'Mengaktifkan...'
                : mode === 'login'
                  ? 'Memproses...'
                  : 'Mengirim Permintaan...'
              : needsAdminSetup
                ? 'Aktifkan Akun Administrator'
                : mode === 'login'
                  ? 'Masuk ke Portal Anggota'
                  : 'Kirim Permintaan Daftar Anggota'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
