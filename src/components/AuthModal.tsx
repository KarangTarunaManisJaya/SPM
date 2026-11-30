import React, { useEffect, useState } from 'react';
import { X, Lock, UserPlus, ArrowRight, Eye, EyeOff } from 'lucide-react';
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
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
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
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const activeDepts = departments.filter((d) => d.active);
    const pool = activeDepts.length > 0 ? activeDepts : departments;
    if (pool.length > 0 && (!departmentId || !pool.some((d) => d.id === departmentId))) {
      setDepartmentId(pool[0].id);
    }
  }, [departments, departmentId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login(identifier, password);
        setStoredToken(res.token);
        onSuccess(res.user);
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
        onSuccess(res.user);
      }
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
              {mode === 'login' ? 'Masuk Portal Anggota SPM' : 'Pendaftaran Anggota Baru'}
            </h2>
            <p className="text-xs text-slate-500">
              Gunakan Email, NIK Karyawan, atau Nomor Anggota SPM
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
              onClick={() => { setMode('register'); setError(''); }}
              className={`flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              } disabled:opacity-50`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Daftar Baru
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Username / Email / NIK / Nomor KTA
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="contoh: anggota@spmfarmasi.or.id atau SPM-FRM-0248"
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
                Hak akses sistem dibedakan berdasarkan peran akun (Anggota, Pengurus, Administrator). Pengunjung tanpa akun tetap berada pada Mode Tamu dengan akses terbatas.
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
                    onChange={(e) => setName(e.target.value)}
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60"
          >
            {loading ? 'Memproses...' : mode === 'login' ? 'Masuk ke Portal Anggota' : 'Daftar & Aktifkan Keanggotaan'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
