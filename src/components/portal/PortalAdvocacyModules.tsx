import React, { useEffect, useState } from 'react';
import { Send, Lock, MessageSquare } from 'lucide-react';
import { api, PortalWorkspaceResponse } from '../../lib/api';

interface PortalAdvocacyModulesProps {
  activeTab: 'aspirasi' | 'konsultasi';
  workspace: PortalWorkspaceResponse;
  onRefresh: () => Promise<void>;
}

export const PortalAdvocacyModules: React.FC<PortalAdvocacyModulesProps> = ({
  activeTab,
  workspace,
  onRefresh,
}) => {
  const [subMode, setSubMode] = useState<'aspirasi' | 'pengaduan'>('aspirasi');

  // Aspiration form
  const [aspTitle, setAspTitle] = useState('');
  const [aspDept, setAspDept] = useState(
    workspace.departments.find((d) => d.id === workspace.user.departmentId && d.active)?.id ||
      workspace.departments.find((d) => d.active)?.id ||
      workspace.user.departmentId
  );
  const [aspContent, setAspContent] = useState('');
  const [aspAnon, setAspAnon] = useState(false);

  // Complaint form
  const [cmpCategory, setCmpCategory] = useState('Upah & Lembur');
  const [cmpUrgency, setCmpUrgency] = useState('Tinggi');
  const [cmpSubject, setCmpSubject] = useState('');
  const [cmpChronology, setCmpChronology] = useState('');

  // Consultation form & reply
  const [conTopic, setConTopic] = useState('');
  const [conText, setConText] = useState('');
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setNotice('');
    setError('');
  }, [activeTab, subMode]);

  useEffect(() => {
    const activeDepts = workspace.departments.filter((d) => d.active);
    if (activeDepts.length > 0 && !activeDepts.some((d) => d.id === aspDept)) {
      setAspDept(
        activeDepts.find((d) => d.id === workspace.user.departmentId)?.id || activeDepts[0].id
      );
    }
  }, [workspace.departments, workspace.user.departmentId, aspDept]);

  const handleSubmitAspiration = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = aspTitle.trim();
    const cleanContent = aspContent.trim();
    if (!cleanTitle || !cleanContent) {
      setError('Judul dan uraian aspirasi wajib diisi.');
      return;
    }
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.submitAspiration({
        departmentId: aspDept,
        title: cleanTitle,
        content: cleanContent,
        isAnonymous: aspAnon,
      });
      setAspTitle('');
      setAspContent('');
      setNotice('Aspirasi Anda telah dicatat dan diteruskan ke koordinator departemen.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim aspirasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = cmpSubject.trim();
    const cleanChronology = cmpChronology.trim();
    if (!cleanSubject || !cleanChronology) {
      setError('Subjek dan kronologi pengaduan wajib diisi.');
      return;
    }
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await api.submitComplaint({
        category: cmpCategory,
        urgency: cmpUrgency,
        subject: cleanSubject,
        chronology: cleanChronology,
        departmentId: workspace.user.departmentId,
      });
      setCmpSubject('');
      setCmpChronology('');
      setNotice(`Pengaduan rahasia berhasil diajukan dengan nomor tiket ${res.complaint.ticketNumber}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengaduan.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = conTopic.trim();
    const cleanText = conText.trim();
    if (!cleanTopic || !cleanText) {
      setError('Topik dan pertanyaan konsultasi wajib diisi.');
      return;
    }
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.createConsultation({ topic: cleanTopic, text: cleanText });
      setConTopic('');
      setConText('');
      setNotice('Sesi konsultasi hukum & bantuan berhasil dibuka.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka sesi konsultasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplyConsultation = async (id: string) => {
    const text = replyTexts[id]?.trim();
    if (!text) return;
    setBusy(true);
    setError('');
    try {
      await api.replyConsultation(id, text);
      setReplyTexts({ ...replyTexts, [id]: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim balasan konsultasi.');
    } finally {
      setBusy(false);
    }
  };

  if (activeTab === 'aspirasi') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Aspirasi dan Pengaduan Anggota</h1>
            <p className="text-sm text-slate-500">
              Sampaikan usulan perbaikan lingkungan kerja atau ajukan pengaduan advokasi ketenagakerjaan secara rahasia.
            </p>
          </div>
          <div className="flex rounded-lg bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => { setSubMode('aspirasi'); setNotice(''); }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                subMode === 'aspirasi' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Aspirasi Departemen
            </button>
            <button
              type="button"
              onClick={() => { setSubMode('pengaduan'); setNotice(''); }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                subMode === 'pengaduan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Pengaduan Advokasi
            </button>
          </div>
        </div>

        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {subMode === 'aspirasi' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form onSubmit={handleSubmitAspiration} className="lg:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start">
              <h2 className="text-base font-bold text-slate-900">Kirim Aspirasi Baru</h2>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Departemen Terkait</label>
                <select
                  value={aspDept}
                  onChange={(e) => setAspDept(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                >
                  {workspace.departments.filter((d) => d.active).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Judul Usulan / Aspirasi</label>
                <input
                  type="text"
                  required
                  value={aspTitle}
                  onChange={(e) => setAspTitle(e.target.value)}
                  placeholder="Ringkasan usulan perbaikan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Uraian Aspirasi</label>
                <textarea
                  rows={4}
                  required
                  value={aspContent}
                  onChange={(e) => setAspContent(e.target.value)}
                  placeholder="Jelaskan kondisi lapangan serta solusi yang diharapkan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={aspAnon}
                  onChange={(e) => setAspAnon(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Sembunyikan nama saya di daftar aspirasi publik (Anonim)
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                Kirim Aspirasi
              </button>
            </form>

            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Riwayat Aspirasi Lintas Departemen</h2>
              {workspace.departmentAspirations.map((asp) => (
                <div key={asp.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{asp.departmentName} · {asp.isAnonymous ? 'Anonim' : asp.authorName} · {asp.createdAt}</span>
                    <span className="font-semibold text-blue-900">{asp.status}</span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900">{asp.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{asp.content}</p>
                  {asp.officialResponse && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Tanggapan Pengurus:</span> {asp.officialResponse}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form onSubmit={handleSubmitComplaint} className="lg:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Lock className="h-3.5 w-3.5 text-blue-900" />
                <span>Kerahasiaan Terjamin oleh Bidang Advokasi SPM</span>
              </div>
              <h2 className="text-base font-bold text-slate-900">Ajukan Pengaduan Ketenagakerjaan</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Kategori Kasus</label>
                  <select
                    value={cmpCategory}
                    onChange={(e) => setCmpCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Upah & Lembur">Upah & Lembur</option>
                    <option value="Keselamatan Kerja (K3)">Keselamatan Kerja (K3)</option>
                    <option value="Status Kerja & Mutasi">Status Kerja & Mutasi</option>
                    <option value="Disiplin & SP">Disiplin & SP</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tingkat Urgensi</label>
                  <select
                    value={cmpUrgency}
                    onChange={(e) => setCmpUrgency(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Tinggi">Tinggi</option>
                    <option value="Mendesak">Mendesak</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Subjek Pengaduan</label>
                <input
                  type="text"
                  required
                  value={cmpSubject}
                  onChange={(e) => setCmpSubject(e.target.value)}
                  placeholder="Contoh: Selisih jam lembur atau teguran tidak sesuai SOP"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kronologi Kejadian</label>
                <textarea
                  rows={5}
                  required
                  value={cmpChronology}
                  onChange={(e) => setCmpChronology(e.target.value)}
                  placeholder="Tuliskan tanggal, waktu, pihak terkait, serta bukti pendukung yang dimiliki..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                Kirim Pengaduan Rahasia
              </button>
            </form>

            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Tiket Pengaduan Saya</h2>
              {workspace.myComplaints.map((cmp) => (
                <div key={cmp.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-800">{cmp.ticketNumber} · {cmp.category}</span>
                    <span className="font-semibold text-blue-900">
                      Status: {cmp.status} ({cmp.urgency})
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900">{cmp.subject}</h3>
                  <p className="mt-1 text-sm text-slate-600">{cmp.chronology}</p>
                  {cmp.assignedOfficer && (
                    <p className="mt-2 text-xs text-slate-500">Pendamping Advokasi: {cmp.assignedOfficer}</p>
                  )}
                  {cmp.resolutionNotes && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Catatan Penyelesaian:</span> {cmp.resolutionNotes}
                    </div>
                  )}
                </div>
              ))}
              {workspace.myComplaints.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  Anda belum memiliki tiket pengaduan aktif.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // KONSULTASI DAN BANTUAN
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Konsultasi dan Bantuan Hukum Ketenagakerjaan</h1>
        <p className="text-sm text-slate-500">
          Tanyakan permasalahan kontrak kerja (PKWT/PKWTT), pasal PKB, cuti, atau perhitungan kompensasi langsung dengan Tim Advokasi SPM.
        </p>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form onSubmit={handleCreateConsultation} className="lg:col-span-4 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start">
          <h2 className="text-base font-bold text-slate-900">Mulai Sesi Konsultasi Baru</h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Topik Konsultasi</label>
            <input
              type="text"
              required
              value={conTopic}
              onChange={(e) => setConTopic(e.target.value)}
              placeholder="Contoh: Prosedur perpanjangan PKWT atau slip lembur"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Pertanyaan Anda</label>
            <textarea
              rows={4}
              required
              value={conText}
              onChange={(e) => setConText(e.target.value)}
              placeholder="Tuliskan pertanyaan secara rinci..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
          >
            Kirim Pertanyaan
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          {workspace.myConsultations.map((con) => (
            <div key={con.id} className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs text-slate-500">
                    {con.memberName} ({con.departmentName}) · {con.createdAt}
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900">{con.topic}</h3>
                </div>
                <span className="text-xs font-semibold text-blue-900">{con.status}</span>
              </div>

              <div className="mt-4 space-y-3">
                {con.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg p-3.5 text-sm ${
                      msg.senderRole === 'pengurus' || msg.senderRole === 'admin'
                        ? 'bg-blue-50 text-slate-800'
                        : 'bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">
                        {msg.senderName} ({msg.senderRole === 'anggota' ? 'Anggota' : 'Tim Advokasi SPM'})
                      </span>
                      <span className="font-mono tabular-nums">{msg.timestamp}</span>
                    </div>
                    <p className="mt-1 leading-relaxed">{msg.text}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex gap-2 border-t border-slate-100 pt-4">
                <input
                  type="text"
                  value={replyTexts[con.id] || ''}
                  onChange={(e) => setReplyTexts({ ...replyTexts, [con.id]: e.target.value })}
                  placeholder="Tulis balasan lanjutan..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReplyConsultation(con.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Send className="h-3.5 w-3.5" />
                  Balas
                </button>
              </div>
            </div>
          ))}
          {workspace.myConsultations.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              <MessageSquare className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2">Belum ada riwayat sesi konsultasi.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
