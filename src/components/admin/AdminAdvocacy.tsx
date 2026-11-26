import React, { useEffect, useState } from 'react';
import { AdminOverviewResponse, api } from '../../lib/api';

interface AdminAdvocacyProps {
  mode: 'aspirasi' | 'pengaduan';
  data: AdminOverviewResponse;
  onRefresh: () => Promise<void>;
}

export const AdminAdvocacy: React.FC<AdminAdvocacyProps> = ({ mode, data, onRefresh }) => {
  const [aspStatus, setAspStatus] = useState<Record<string, string>>({});
  const [aspReply, setAspReply] = useState<Record<string, string>>({});

  const [cmpStatus, setCmpStatus] = useState<Record<string, string>>({});
  const [cmpOfficer, setCmpOfficer] = useState<Record<string, string>>({});
  const [cmpNotes, setCmpNotes] = useState<Record<string, string>>({});
  const [conReply, setConReply] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setNoticeMsg('');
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
      setNoticeMsg('Tanggapan aspirasi berhasil disimpan.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui aspirasi.');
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

  if (mode === 'aspirasi') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Aspirasi Departemen</h1>
          <p className="text-sm text-slate-500">
            Tinjau masukan dari 24 departemen, ubah status tindak lanjut, dan berikan tanggapan resmi organisasi.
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

        <div className="space-y-4">
          {data.aspirations.map((asp) => (
            <div key={asp.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  <strong className="text-slate-900">{asp.departmentName}</strong> ·{' '}
                  {asp.isAnonymous ? 'Anonim' : asp.authorName} · {asp.createdAt}
                </span>
                <span className="font-semibold text-blue-900">Status Saat Ini: {asp.status}</span>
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
                    className="w-full rounded-lg bg-blue-900 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // PENGADUAN & KONSULTASI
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

        {data.complaints.map((cmp) => (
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
                  className="w-full rounded-lg bg-blue-900 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                >
                  Perbarui
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Antrian Konsultasi Anggota */}
      <div className="space-y-4 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-bold text-slate-900">Antrian Konsultasi Anggota</h2>
        {data.consultations.map((con) => (
          <div key={con.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{con.memberName} ({con.departmentName}) · {con.createdAt}</span>
              <span className="font-semibold text-blue-900">{con.status}</span>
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
                placeholder="Balas konsultasi anggota sebagai Tim Advokasi..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReplyConsult(con.id)}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Kirim Balasan
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
