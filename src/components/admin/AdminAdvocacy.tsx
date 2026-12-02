import React, { useEffect, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { AdminOverviewResponse, api } from '../../lib/api';
import { Consultation } from '../../types/spm';

interface AdminAdvocacyProps {
  mode: 'aspirasi' | 'pengaduan';
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

export const AdminAdvocacy: React.FC<AdminAdvocacyProps> = ({ mode, data, onRefresh }) => {
  const [aspStatus, setAspStatus] = useState<Record<string, string>>({});
  const [aspReply, setAspReply] = useState<Record<string, string>>({});
  const [aspSearch, setAspSearch] = useState('');
  const [aspFilterStatus, setAspFilterStatus] = useState<'Semua' | 'Baru' | 'Ditinjau' | 'Diakomodasi'>('Semua');
  const [confirmDeleteAspId, setConfirmDeleteAspId] = useState<string | null>(null);

  const [cmpStatus, setCmpStatus] = useState<Record<string, string>>({});
  const [cmpOfficer, setCmpOfficer] = useState<Record<string, string>>({});
  const [cmpNotes, setCmpNotes] = useState<Record<string, string>>({});
  const [cmpSearch, setCmpSearch] = useState('');
  const [cmpFilterStatus, setCmpFilterStatus] = useState<'Semua' | 'Diajukan' | 'Verifikasi' | 'Mediasi Bipartit' | 'Selesai'>('Semua');

  const [conReply, setConReply] = useState<Record<string, string>>({});
  const [conFilterStatus, setConFilterStatus] = useState<'Semua' | Consultation['status']>('Semua');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setNoticeMsg('');
    setConfirmDeleteAspId(null);
  }, [mode]);

  const handleSaveAspiration = async (id: string, currentStatus: string, currentReply?: string) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateAspiration(id, {
        status: aspStatus[id] || currentStatus,
        officialResponse: aspReply[id] ?? currentReply ?? '',
      });
      setAspStatus((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setAspReply((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setNoticeMsg('Tanggapan aspirasi berhasil disimpan.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui aspirasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAspiration = async (id: string) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminDeleteAspiration(id);
      setConfirmDeleteAspId(null);
      setNoticeMsg('Aspirasi berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus aspirasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveComplaint = async (
    id: string,
    currentStatus: string,
    currentOfficer?: string,
    currentNotes?: string
  ) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateComplaint(id, {
        status: cmpStatus[id] || currentStatus,
        assignedOfficer: cmpOfficer[id] ?? currentOfficer ?? '',
        resolutionNotes: cmpNotes[id] ?? currentNotes ?? '',
      });
      setCmpStatus((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setCmpOfficer((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setCmpNotes((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setNoticeMsg('Status pengaduan berhasil diperbarui dan anggota telah menerima notifikasi.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui pengaduan.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplyConsult = async (id: string) => {
    const text = conReply[id]?.trim();
    if (!text) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.replyConsultation(id, text);
      setConReply({ ...conReply, [id]: '' });
      setNoticeMsg('Balasan konsultasi telah dikirimkan kepada anggota.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim balasan konsultasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeConsultStatus = async (id: string, status: Consultation['status']) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await api.adminUpdateConsultationStatus(id, status);
      setNoticeMsg(`Status konsultasi diperbarui menjadi "${status}".`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status konsultasi.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'aspirasi') {
    const filteredAspirations = data.aspirations.filter((asp) => {
      if (aspFilterStatus !== 'Semua' && asp.status !== aspFilterStatus) return false;
      if (aspSearch.trim()) {
        const q = aspSearch.trim().toLowerCase();
        const hit =
          asp.title.toLowerCase().includes(q) ||
          asp.content.toLowerCase().includes(q) ||
          asp.departmentName.toLowerCase().includes(q) ||
          (!asp.isAnonymous && asp.authorName.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Aspirasi Departemen</h1>
          <p className="text-sm text-slate-500">
            Tinjau masukan dari seluruh departemen, ubah status tindak lanjut, dan berikan tanggapan resmi organisasi.
          </p>
        </div>

        {noticeMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {noticeMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-12 sm:items-center">
          <div className="relative sm:col-span-7">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={aspSearch}
              onChange={(e) => setAspSearch(e.target.value)}
              placeholder="Cari judul aspirasi, isi, atau departemen..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
            />
          </div>
          <div className="sm:col-span-5 flex items-center gap-2">
            <select
              value={aspFilterStatus}
              onChange={(e) => setAspFilterStatus(e.target.value as 'Semua' | 'Baru' | 'Ditinjau' | 'Diakomodasi')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
            >
              <option value="Semua">Semua Status</option>
              <option value="Baru">Baru</option>
              <option value="Ditinjau">Ditinjau</option>
              <option value="Diakomodasi">Diakomodasi</option>
            </select>
            <span className="shrink-0 font-mono text-xs text-slate-500 tabular-nums">
              {filteredAspirations.length}/{data.aspirations.length}
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {filteredAspirations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Tidak ada aspirasi yang sesuai dengan filter saat ini.
            </div>
          ) : (
            filteredAspirations.map((asp) => (
              <div key={asp.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    <strong className="text-slate-900">{asp.departmentName}</strong> ·{' '}
                    {asp.isAnonymous ? 'Anonim' : asp.authorName} · {asp.createdAt}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-blue-900">Status Saat Ini: {asp.status}</span>
                    {confirmDeleteAspId === asp.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteAspiration(asp.id)}
                          className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Yakin Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAspId(null)}
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAspId(asp.id)}
                        title="Hapus Aspirasi"
                        className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">{asp.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">{asp.content}</p>
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-slate-600">Status Tindak Lanjut</label>
                    <select
                      value={aspStatus[asp.id] || asp.status}
                      onChange={(e) => setAspStatus({ ...aspStatus, [asp.id]: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                    >
                      <option value="Baru">Baru</option>
                      <option value="Ditinjau">Ditinjau</option>
                      <option value="Diakomodasi">Diakomodasi</option>
                    </select>
                  </div>
                  <div className="sm:col-span-7">
                    <label className="mb-1 block text-xs font-medium text-slate-600">Tanggapan Resmi Pengurus</label>
                    <input
                      type="text"
                      value={aspReply[asp.id] ?? asp.officialResponse ?? ''}
                      onChange={(e) => setAspReply({ ...aspReply, [asp.id]: e.target.value })}
                      placeholder="Tulis tindak lanjut atau jadwal pembahasan bipartit..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveAspiration(asp.id, asp.status, asp.officialResponse)}
                      className="w-full rounded-lg bg-blue-900 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                    >
                      Simpan
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // PENGADUAN & KONSULTASI
  const filteredComplaints = data.complaints.filter((cmp) => {
    if (cmpFilterStatus !== 'Semua' && cmp.status !== cmpFilterStatus) return false;
    if (cmpSearch.trim()) {
      const q = cmpSearch.trim().toLowerCase();
      const hit =
        cmp.ticketNumber.toLowerCase().includes(q) ||
        cmp.subject.toLowerCase().includes(q) ||
        cmp.authorName.toLowerCase().includes(q) ||
        cmp.departmentName.toLowerCase().includes(q) ||
        cmp.category.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const filteredConsultations = data.consultations.filter(
    (con) => conFilterStatus === 'Semua' || con.status === conFilterStatus
  );

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Pengaduan & Kasus Advokasi</h1>
          <p className="text-sm text-slate-500">
            Tangani kasus upah, lembur, keselamatan kerja (K3), serta penugasan pendamping advokasi.
          </p>
        </div>

        {noticeMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {noticeMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-12 sm:items-center">
          <div className="relative sm:col-span-7">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={cmpSearch}
              onChange={(e) => setCmpSearch(e.target.value)}
              placeholder="Cari nomor tiket, subjek kasus, pelapor, atau departemen..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-blue-900 focus:outline-hidden"
            />
          </div>
          <div className="sm:col-span-5 flex items-center gap-2">
            <select
              value={cmpFilterStatus}
              onChange={(e) =>
                setCmpFilterStatus(
                  e.target.value as 'Semua' | 'Diajukan' | 'Verifikasi' | 'Mediasi Bipartit' | 'Selesai'
                )
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-900 focus:outline-hidden"
            >
              <option value="Semua">Semua Status Kasus</option>
              <option value="Diajukan">Diajukan</option>
              <option value="Verifikasi">Verifikasi</option>
              <option value="Mediasi Bipartit">Mediasi Bipartit</option>
              <option value="Selesai">Selesai</option>
            </select>
            <span className="shrink-0 font-mono text-xs text-slate-500 tabular-nums">
              {filteredComplaints.length}/{data.complaints.length}
            </span>
          </div>
        </div>

        {filteredComplaints.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Tidak ada tiket pengaduan yang sesuai dengan filter.
          </div>
        ) : (
          filteredComplaints.map((cmp) => (
            <div key={cmp.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-blue-900">
                  {cmp.ticketNumber} · {cmp.category} · Urgensi: {cmp.urgency}
                </span>
                <span>
                  {cmp.authorName} ({cmp.departmentName}) · {cmp.createdAt}
                </span>
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">{cmp.subject}</h2>
                <p className="mt-1 text-sm text-slate-600">{cmp.chronology}</p>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-600">Status Penanganan</label>
                  <select
                    value={cmpStatus[cmp.id] || cmp.status}
                    onChange={(e) => setCmpStatus({ ...cmpStatus, [cmp.id]: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                  >
                    <option value="Diajukan">Diajukan</option>
                    <option value="Verifikasi">Verifikasi</option>
                    <option value="Mediasi Bipartit">Mediasi Bipartit</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-slate-600">Pengurus Pendamping</label>
                  <input
                    type="text"
                    value={cmpOfficer[cmp.id] ?? cmp.assignedOfficer ?? ''}
                    onChange={(e) => setCmpOfficer({ ...cmpOfficer, [cmp.id]: e.target.value })}
                    placeholder="Nama pengurus advokasi"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-medium text-slate-600">Catatan Penyelesaian</label>
                  <input
                    type="text"
                    value={cmpNotes[cmp.id] ?? cmp.resolutionNotes ?? ''}
                    onChange={(e) => setCmpNotes({ ...cmpNotes, [cmp.id]: e.target.value })}
                    placeholder="Progres mediasi atau hasil keputusan..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleSaveComplaint(cmp.id, cmp.status, cmp.assignedOfficer, cmp.resolutionNotes)
                    }
                    className="w-full rounded-lg bg-blue-900 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
                  >
                    Perbarui
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Antrian Konsultasi Anggota */}
      <div className="space-y-4 border-t border-slate-200 pt-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-lg font-bold text-slate-900">Antrian Konsultasi Anggota</h2>
          <select
            value={conFilterStatus}
            onChange={(e) => setConFilterStatus(e.target.value as 'Semua' | Consultation['status'])}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 self-start"
          >
            <option value="Semua">Semua Status Konsultasi ({data.consultations.length})</option>
            <option value="Menunggu Balasan">Menunggu Balasan</option>
            <option value="Aktif">Aktif</option>
            <option value="Ditutup">Ditutup</option>
          </select>
        </div>

        {filteredConsultations.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            Tidak ada sesi konsultasi untuk status tersebut.
          </div>
        ) : (
          filteredConsultations.map((con) => (
            <div key={con.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>{con.memberName} ({con.departmentName}) · {con.createdAt}</span>
                <select
                  value={con.status}
                  disabled={busy}
                  onChange={(e) => handleChangeConsultStatus(con.id, e.target.value as Consultation['status'])}
                  aria-label="Ubah status konsultasi"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-blue-900 focus:border-blue-900 focus:outline-hidden"
                >
                  <option value="Menunggu Balasan">Menunggu Balasan</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Ditutup">Ditutup</option>
                </select>
              </div>
              <h3 className="text-sm font-bold text-slate-900">{con.topic}</h3>
              <div className="space-y-2">
                {con.messages.map((m) => (
                  <div key={m.id} className="rounded-lg bg-slate-50 p-3 text-xs">
                    <span className="font-semibold text-slate-900">{m.senderName}: </span>
                    <span className="text-slate-700">{m.text}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={conReply[con.id] || ''}
                  onChange={(e) => setConReply({ ...conReply, [con.id]: e.target.value })}
                  placeholder={con.status === 'Ditutup' ? 'Sesi ditutup (aktifkan kembali untuk membalas)...' : 'Balas konsultasi anggota sebagai Tim Advokasi...'}
                  disabled={con.status === 'Ditutup'}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs disabled:bg-slate-50"
                />
                <button
                  type="button"
                  disabled={busy || con.status === 'Ditutup'}
                  onClick={() => handleReplyConsult(con.id)}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Kirim Balasan
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
