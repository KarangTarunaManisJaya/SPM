import React, { useEffect, useState } from 'react';
import { MapPin, Mail, Phone, Clock, Send } from 'lucide-react';
import { Department, SystemSettings } from '../../types/spm';
import { api } from '../../lib/api';

interface ContactPageProps {
  settings: SystemSettings;
  departments: Department[];
}

export const ContactPage: React.FC<ContactPageProps> = ({ settings, departments }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState(
    departments.find((d) => d.active)?.name || 'Umum / Eksternal'
  );
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const activeNames = departments.filter((d) => d.active).map((d) => d.name);
    if (
      department !== 'Umum / Eksternal' &&
      activeNames.length > 0 &&
      !activeNames.includes(department)
    ) {
      setDepartment(activeNames[0]);
    }
  }, [departments, department]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSentNotice('');
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (!cleanName || !cleanEmail || !cleanSubject || !cleanMessage) {
      setError('Nama, email, subjek, dan isi pesan wajib diisi.');
      return;
    }
    setSending(true);
    try {
      await api.sendContact({
        name: cleanName,
        email: cleanEmail,
        department,
        subject: cleanSubject,
        message: cleanMessage,
      });
      setSentNotice('Pesan Anda telah diteruskan ke Sekretariat SPM Farmasi. Pengurus piket akan merespons melalui email.');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-6 py-12">
      <div className="border-b border-slate-200 pb-8">
        <p className="text-xs font-semibold text-blue-900">Sekretariat & Layanan Informasi</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Kontak dan Hubungi Kami
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
          Kunjungi kantor sekretariat kami atau kirimkan pertanyaan resmi terkait keanggotaan, advokasi ketenagakerjaan, dan hubungan industrial.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Info & Lokasi Sekretariat */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="text-lg font-bold text-slate-900">Informasi Sekretariat Resmi</h2>

            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-blue-900" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Alamat Sekretariat</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-800">{settings.secretariatAddress}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-blue-900" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Email Organisasi</p>
                <p className="mt-1 text-sm font-medium text-slate-800">{settings.officialEmail}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-5 w-5 shrink-0 text-blue-900" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Nomor Kontak & Hotline Advokasi</p>
                <p className="mt-1 font-mono text-sm text-slate-800">{settings.officialPhone}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-blue-900" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Jam Pelayanan Tatap Muka</p>
                <p className="mt-1 text-sm text-slate-800">
                  Senin – Jumat: 08:00 – 17:00 WIB · Piket Pergantian Shift: 21:00 – 22:30 WIB
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-900 p-6 text-white">
            <p className="text-xs font-semibold text-blue-300">Lokasi Sekretariat</p>
            <h3 className="mt-1 text-base font-bold">Area Blok B-04 · Sisi Timur Gedung Kantin Utama</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Akses mudah dari gerbang pos jaga Security utama maupun koridor penghubung gedung Production dan Warehouse.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 font-mono text-xs text-slate-300">
              <div>
                <span className="block text-[11px] text-slate-400">Koordinat Kawasan</span>
                <span>-6.3291° LS, 107.1422° BT</span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-400">Ekstensi PABX Pabrik</span>
                <span>Ext. 4401 / 4402</span>
              </div>
            </div>
          </div>
        </div>

        {/* Formulir Pesan */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-8">
          <h2 className="text-xl font-bold text-slate-900">Formulir Pesan Sekretariat</h2>
          <p className="mt-1 text-sm text-slate-500">
            Pesan Anda akan tercatat langsung pada panel pengelola sekretariat SPM.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {sentNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {sentNotice}
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama pengirim"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Email Balasan</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Departemen / Instansi</label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  {departments.filter((d) => d.active).map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                  <option value="Umum / Eksternal">Umum / Pihak Eksternal</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Subjek Pesan</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Topik pesan atau pertanyaan"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Isi Pesan</label>
              <textarea
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tuliskan pesan, pertanyaan, atau permohonan audiensi..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-950 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Mengirim Pesan...' : 'Kirim Pesan ke Sekretariat'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
