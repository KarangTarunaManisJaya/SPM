import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Calendar,
  MapPin,
  Send,
  Bell,
  X,
  Download,
  ExternalLink,
  Clock,
  Lock,
  ShieldCheck,
  RefreshCw,
  Building2,
  Search,
  Trash2,
  CheckCheck,
} from 'lucide-react';
import { api, isProtectedDownloadUrl, PortalWorkspaceResponse } from '../../lib/api';
import { safeHrefUrl } from '../../lib/assetUrl';
import { UnionDocument } from '../../types/spm';
import { buildGoogleCalendarUrl, downloadIcsFile } from '../../lib/calendarExport';
import { todayJakartaIso } from '../../lib/jakartaTime';

interface PortalCommunityModulesProps {
  activeTab: 'voting' | 'forum' | 'kegiatan' | 'dokumen' | 'iuran' | 'notifikasi';
  workspace: PortalWorkspaceResponse;
  onRefresh: () => Promise<void>;
}

export const PortalCommunityModules: React.FC<PortalCommunityModulesProps> = ({
  activeTab,
  workspace,
  onRefresh,
}) => {
  const [selectedChoices, setSelectedChoices] = useState<Record<string, string>>({});
  const [changingPollId, setChangingPollId] = useState<string | null>(null);
  const [forumTopic, setForumTopic] = useState('PKB & Regulasi');
  const [forumTitle, setForumTitle] = useState('');
  const [forumContent, setForumContent] = useState('');
  const [forumReplies, setForumReplies] = useState<Record<string, string>>({});
  const [forumSearch, setForumSearch] = useState('');
  const [forumTopicFilter, setForumTopicFilter] = useState('Semua');
  const [confirmDeleteThreadId, setConfirmDeleteThreadId] = useState<string | null>(null);
  const [docPreview, setDocPreview] = useState<UnionDocument | null>(null);
  const [docSearch, setDocSearch] = useState('');
  const [docCatFilter, setDocCatFilter] = useState<'Semua' | UnionDocument['category']>('Semua');
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [busy, setBusy] = useState(false);
  const [docDownloadBusyId, setDocDownloadBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setNotice('');
    setError('');
    setConfirmDeleteThreadId(null);
  }, [activeTab]);

  const handleVote = async (pollId: string) => {
    const optionId = selectedChoices[pollId];
    if (!optionId) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.votePoll(pollId, optionId);
      setChangingPollId(null);
      setNotice('Suara Anda telah terekam secara demokratis dan rahasia.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim suara voting.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.createForumThread({ topic: forumTopic, title: forumTitle, content: forumContent });
      setForumTitle('');
      setForumContent('');
      setNotice('Topik diskusi baru berhasil diterbitkan.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat topik diskusi.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplyThread = async (threadId: string) => {
    const txt = forumReplies[threadId]?.trim();
    if (!txt) return;
    setBusy(true);
    setError('');
    try {
      await api.replyForumThread(threadId, txt);
      setForumReplies({ ...forumReplies, [threadId]: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim tanggapan diskusi.');
    } finally {
      setBusy(false);
    }
  };

  const handleEventRegister = async (eventId: string) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.registerEvent(eventId);
      setNotice('Pendaftaran kegiatan Anda berhasil dikonfirmasi.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftar kegiatan.');
    } finally {
      setBusy(false);
    }
  };

  const handleEventUnregister = async (eventId: string) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.unregisterEvent(eventId);
      setNotice('Pendaftaran kegiatan Anda berhasil dibatalkan.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan pendaftaran.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.deleteForumThread(threadId);
      setConfirmDeleteThreadId(null);
      setNotice('Topik diskusi berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus topik diskusi.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkRead = async (notifId: string) => {
    setError('');
    try {
      await api.markNotificationRead(notifId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menandai notifikasi telah dibaca.');
    }
  };

  const handleMarkAllRead = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.markAllNotificationsRead();
      setNotice(
        res.markedCount > 0
          ? `${res.markedCount} notifikasi ditandai telah dibaca.`
          : 'Semua notifikasi sudah terbaca.'
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menandai seluruh notifikasi.');
    } finally {
      setBusy(false);
    }
  };

  if (activeTab === 'voting') {
    const todayIso = todayJakartaIso();

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Voting dan Polling Anggota</h1>
          <p className="text-sm text-slate-500">
            Sistem e-voting satu anggota satu suara untuk keputusan strategis organisasi.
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

        {workspace.polls.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada agenda voting yang diterbitkan saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {workspace.polls.map((poll) => {
              const hasVoted = poll.votedUserIds.includes(workspace.user.id);
              const totalVotes = poll.options.reduce((s, o) => s + o.votes, 0);
              const isExpired = Boolean(poll.deadline && poll.deadline < todayIso);
              const isDeptAllowed =
                !poll.targetDepartmentId ||
                poll.targetDepartmentId === 'all' ||
                poll.targetDepartmentId === workspace.user.departmentId;
              const isActiveMember = workspace.user.status === 'aktif';
              const targetDeptName =
                !poll.targetDepartmentId || poll.targetDepartmentId === 'all'
                  ? 'Semua Anggota'
                  : workspace.departments.find((d) => d.id === poll.targetDepartmentId)?.name ||
                    poll.targetDepartmentId;

              const canVoteNow = poll.active && !isExpired && isDeptAllowed && isActiveMember;
              const isChanging = changingPollId === poll.id && canVoteNow && Boolean(poll.allowChangeVote);
              const showBallotChoices = (!hasVoted && canVoteNow) || isChanging;
              const activeChoiceId = selectedChoices[poll.id] || poll.myOptionId || '';
              const quorumTarget = poll.quorumTarget || 0;
              const quorumPct =
                quorumTarget > 0 ? Math.min(100, Math.round((totalVotes / quorumTarget) * 100)) : 0;

              return (
                <div key={poll.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ${
                            !poll.active
                              ? 'bg-slate-100 text-slate-600'
                              : isExpired
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {!poll.active ? (
                            <>
                              <Lock className="h-3 w-3" />
                              Ditutup
                            </>
                          ) : isExpired ? (
                            <>
                              <Clock className="h-3 w-3" />
                              Kedaluwarsa
                            </>
                          ) : (
                            'Sedang Berlangsung'
                          )}
                        </span>
                        <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-900">
                          {poll.category || 'Umum'}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                          <Building2 className="h-3 w-3 text-slate-400" />
                          {targetDeptName}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums">
                        Batas: {poll.deadline} · {totalVotes} Suara
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-bold text-slate-900">{poll.title}</h2>
                    {poll.description && (
                      <p className="mt-1 text-sm text-slate-600">{poll.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                        {poll.anonymous !== false ? 'Suara Anonim & Rahasia' : 'Partisipasi Terbuka'}
                      </span>
                      {poll.allowChangeVote && (
                        <span className="inline-flex items-center gap-1 text-teal-700">
                          <RefreshCw className="h-3 w-3" />
                          Pilihan dapat diubah sebelum batas waktu
                        </span>
                      )}
                    </div>

                    {quorumTarget > 0 && (
                      <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">Target Kuorum</span>
                          <span className="font-mono font-semibold text-slate-700 tabular-nums">
                            {totalVotes} / {quorumTarget} suara ({quorumPct}%)
                          </span>
                        </div>
                        <svg viewBox="0 0 1000 8" className="h-2 w-full overflow-hidden rounded-full" preserveAspectRatio="none">
                          <rect x="0" y="0" width="1000" height="8" rx="4" className="fill-slate-200" />
                          {quorumPct > 0 && (
                            <rect
                              x="0"
                              y="0"
                              width={Math.max(8, quorumPct * 10)}
                              height="8"
                              rx="4"
                              className={totalVotes >= quorumTarget ? 'fill-emerald-600' : 'fill-blue-900'}
                            />
                          )}
                        </svg>
                      </div>
                    )}

                    <div className="mt-5 space-y-3">
                      {poll.options.map((opt) => {
                        const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                        const chosen = activeChoiceId === opt.id;
                        const isMySavedVote = poll.myOptionId === opt.id;

                        if (!showBallotChoices) {
                          return (
                            <div key={opt.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-medium text-slate-800">
                                  {opt.label}
                                  {isMySavedVote && (
                                    <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                                      Pilihan Anda
                                    </span>
                                  )}
                                </span>
                                <span className="shrink-0 font-mono font-semibold text-slate-900 tabular-nums">
                                  {pct}% ({opt.votes})
                                </span>
                              </div>
                              <svg viewBox="0 0 1000 8" className="h-2 w-full overflow-hidden rounded-full" preserveAspectRatio="none">
                                <rect x="0" y="0" width="1000" height="8" rx="4" className="fill-slate-100" />
                                {pct > 0 && (
                                  <rect
                                    x="0"
                                    y="0"
                                    width={Math.max(8, pct * 10)}
                                    height="8"
                                    rx="4"
                                    className={isMySavedVote ? 'fill-emerald-600' : 'fill-blue-900'}
                                  />
                                )}
                              </svg>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedChoices({ ...selectedChoices, [poll.id]: opt.id })}
                            className={`block w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                              chosen
                                ? 'border-blue-900 bg-blue-50 font-semibold text-blue-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    {!isActiveMember ? (
                      <p className="text-xs font-medium text-amber-700">
                        Hanya anggota berstatus Aktif yang dapat memberikan suara pada voting ini.
                      </p>
                    ) : !isDeptAllowed ? (
                      <p className="text-xs font-medium text-slate-600">
                        Voting ini khusus untuk anggota departemen <span className="font-semibold">{targetDeptName}</span>.
                      </p>
                    ) : isChanging ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!selectedChoices[poll.id] || busy}
                          onClick={() => handleVote(poll.id)}
                          className="rounded-lg bg-blue-900 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300"
                        >
                          Simpan Perubahan Pilihan
                        </button>
                        <button
                          type="button"
                          onClick={() => setChangingPollId(null)}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </div>
                    ) : hasVoted ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          Anda sudah memberikan suara pada voting ini
                        </span>
                        {canVoteNow && poll.allowChangeVote && (
                          <button
                            type="button"
                            onClick={() => {
                              if (poll.myOptionId && !selectedChoices[poll.id]) {
                                setSelectedChoices({ ...selectedChoices, [poll.id]: poll.myOptionId });
                              }
                              setChangingPollId(poll.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-slate-50"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Ubah Pilihan
                          </button>
                        )}
                      </div>
                    ) : canVoteNow ? (
                      <button
                        type="button"
                        disabled={!selectedChoices[poll.id] || busy}
                        onClick={() => handleVote(poll.id)}
                        className="rounded-lg bg-blue-900 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300"
                      >
                        Kirim Suara Saya
                      </button>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {isExpired
                          ? `Batas waktu pemungutan suara berakhir pada ${poll.deadline}.`
                          : 'Pemungutan suara saat ini sedang ditutup oleh pengurus.'}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'forum') {
    const isStaff = workspace.user.role === 'pengurus' || workspace.user.role === 'admin';
    const q = forumSearch.trim().toLowerCase();
    const filteredThreads = workspace.forumThreads.filter((th) => {
      const matchTopic = forumTopicFilter === 'Semua' || th.topic === forumTopicFilter;
      const matchQuery =
        !q ||
        th.title.toLowerCase().includes(q) ||
        th.content.toLowerCase().includes(q) ||
        th.authorName.toLowerCase().includes(q) ||
        th.departmentName.toLowerCase().includes(q);
      return matchTopic && matchQuery;
    });

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Forum Diskusi Anggota</h1>
          <p className="text-sm text-slate-500">
            Ruang diskusi terbuka antar pekerja lintas 24 departemen mengenai PKB, K3, dan kesejahteraan.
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
          <form onSubmit={handleCreateThread} className="lg:col-span-4 space-y-4 rounded-xl border border-slate-200 bg-white p-6 self-start">
            <h2 className="text-base font-bold text-slate-900">Buat Topik Diskusi Baru</h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Kategori Topik</label>
              <select
                value={forumTopic}
                onChange={(e) => setForumTopic(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              >
                <option value="PKB & Regulasi">PKB & Regulasi</option>
                <option value="K3 & Lingkungan Kerja">K3 & Lingkungan Kerja</option>
                <option value="Kesejahteraan">Kesejahteraan</option>
                <option value="Umum">Umum</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Judul Diskusi</label>
              <input
                type="text"
                required
                value={forumTitle}
                onChange={(e) => setForumTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Isi Diskusi</label>
              <textarea
                rows={4}
                required
                value={forumContent}
                onChange={(e) => setForumContent(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-900 focus:outline-hidden"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950"
            >
              Terbitkan Topik
            </button>
          </form>

          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={forumSearch}
                  onChange={(e) => setForumSearch(e.target.value)}
                  placeholder="Cari judul diskusi, isi, penulis, atau departemen..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-blue-900 focus:outline-hidden"
                />
              </div>
              <select
                value={forumTopicFilter}
                onChange={(e) => setForumTopicFilter(e.target.value)}
                aria-label="Filter topik diskusi"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-900 focus:outline-hidden"
              >
                <option value="Semua">Semua Topik</option>
                <option value="PKB & Regulasi">PKB &amp; Regulasi</option>
                <option value="K3 & Lingkungan Kerja">K3 &amp; Lingkungan Kerja</option>
                <option value="Kesejahteraan">Kesejahteraan</option>
                <option value="Umum">Umum</option>
              </select>
            </div>

            {filteredThreads.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Tidak ada topik diskusi yang sesuai filter saat ini.
              </div>
            ) : (
              filteredThreads.map((th) => {
                const canDelete = isStaff || th.authorId === workspace.user.id;
                const confirmingDelete = confirmDeleteThreadId === th.id;
                return (
                  <div key={th.id} className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>{th.topic} · {th.authorName} ({th.departmentName})</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums">{th.createdAt}</span>
                        {canDelete && !confirmingDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteThreadId(th.id)}
                            className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                    {confirmingDelete && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                        <span>Hapus topik diskusi ini secara permanen?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteThreadId(null)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteThread(th.id)}
                            className="rounded bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-800"
                          >
                            Ya, Hapus
                          </button>
                        </div>
                      </div>
                    )}
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{th.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{th.content}</p>

                    {th.replies.length > 0 && (
                      <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
                        {th.replies.map((rep) => (
                          <div key={rep.id} className="rounded-lg bg-slate-50 p-3 text-xs">
                            <div className="flex items-center justify-between text-slate-500">
                              <span className="font-semibold text-slate-800">{rep.authorName} ({rep.departmentName})</span>
                              <span className="font-mono tabular-nums">{rep.createdAt}</span>
                            </div>
                            <p className="mt-1 text-slate-700">{rep.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                      <input
                        type="text"
                        value={forumReplies[th.id] || ''}
                        onChange={(e) => setForumReplies({ ...forumReplies, [th.id]: e.target.value })}
                        placeholder="Tulis tanggapan Anda..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-900 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReplyThread(th.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Send className="h-3 w-3" />
                        Kirim
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'kegiatan') {
    const myRegisteredEvents = workspace.events.filter((ev) =>
      ev.registeredUserIds.includes(workspace.user.id)
    );

    const handleExportAllIcs = () => {
      downloadIcsFile(workspace.events, 'semua-agenda-spm-farmasi.ics');
      setNotice(`Berhasil mengekspor ${workspace.events.length} agenda kegiatan ke format iCal (.ics).`);
    };

    const handleExportMineIcs = () => {
      downloadIcsFile(myRegisteredEvents, 'agenda-terdaftar-spm.ics');
      setNotice(`Berhasil mengekspor ${myRegisteredEvents.length} agenda terdaftar Anda ke format iCal (.ics).`);
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Kegiatan dan Pendaftaran Anggota</h1>
            <p className="text-sm text-slate-500">
              Daftar seluruh agenda organisasi, status keikutsertaan, serta ekspor ke iCal (.ics) dan Google Calendar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            {myRegisteredEvents.length > 0 && (
              <button
                type="button"
                onClick={handleExportMineIcs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor Agenda Saya (.ics)
              </button>
            )}
            <button
              type="button"
              disabled={workspace.events.length === 0}
              onClick={handleExportAllIcs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor Semua ke iCal (.ics)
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

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {workspace.events.map((ev) => {
            const todayJakarta = todayJakartaIso();
            const registered = ev.registeredUserIds.includes(workspace.user.id);
            const total = ev.registeredUserIds.length + ev.registeredGuests.length;
            const isClosed = ev.status === 'selesai';
            const isFull = ev.status === 'penuh' || total >= ev.quota;
            const isDeadlinePassed = Boolean(
              ev.registrationDeadline && ev.registrationDeadline < todayJakarta
            );
            return (
              <div key={ev.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-blue-900">{ev.category}</span>
                    <span className="font-mono tabular-nums">{total}/{ev.quota} peserta</span>
                  </div>
                  <h2 className="mt-1.5 text-base font-bold text-slate-900">{ev.title}</h2>
                  <p className="mt-1.5 text-sm text-slate-600">{ev.description}</p>
                  <div className="mt-3 space-y-1 text-xs text-slate-500">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      <span className="font-mono tabular-nums">{ev.date}</span> · {ev.time}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {ev.location}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {registered ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          Terdaftar
                        </span>
                        {!isClosed && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleEventUnregister(ev.id)}
                            className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Batalkan Pendaftaran
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || isFull || isClosed || isDeadlinePassed}
                        onClick={() => handleEventRegister(ev.id)}
                        className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:bg-slate-300"
                      >
                        {isClosed
                          ? 'Kegiatan Selesai'
                          : isDeadlinePassed
                            ? 'Pendaftaran Ditutup'
                            : isFull
                              ? 'Kuota Penuh'
                              : 'Daftar Sekarang'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        downloadIcsFile([ev], `agenda-${ev.id}.ics`);
                        setNotice(`File iCal untuk "${ev.title}" berhasil diunduh.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
                      title="Unduh file iCalendar (.ics)"
                    >
                      <Download className="h-3 w-3" />
                      .ics
                    </button>
                    <a
                      href={buildGoogleCalendarUrl(ev)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-900 transition-colors hover:border-blue-300 hover:bg-blue-50"
                      title="Tambahkan langsung ke Google Calendar"
                    >
                      Google Calendar
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeTab === 'dokumen') {
    const dq = docSearch.trim().toLowerCase();
    const filteredDocs = workspace.documents.filter((doc) => {
      const matchCat = docCatFilter === 'Semua' || doc.category === docCatFilter;
      const matchQ =
        !dq ||
        doc.title.toLowerCase().includes(dq) ||
        doc.summary.toLowerCase().includes(dq) ||
        (doc.documentNumber || '').toLowerCase().includes(dq) ||
        (doc.issuer || '').toLowerCase().includes(dq) ||
        (doc.tags || []).some((t) => t.toLowerCase().includes(dq));
      return matchCat && matchQ;
    });

    const previewSafeUrl = docPreview?.attachmentUrl ? safeHrefUrl(docPreview.attachmentUrl) : '#';

    const handleDownloadDoc = async (doc: UnionDocument) => {
      if (!doc.attachmentUrl) return;
      setError('');
      setDocDownloadBusyId(doc.id);
      try {
        await api.downloadProtectedFile(doc.attachmentUrl, doc.attachmentName || `${doc.title}.pdf`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengunduh dokumen anggota.');
      } finally {
        setDocDownloadBusyId(null);
      }
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Repositori Dokumen Anggota</h1>
          <p className="text-sm text-slate-500">Naskah resmi AD/ART, PKB, formulir surat kuasa advokasi, dan notulen rapat.</p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder="Cari judul dokumen, nomor surat, penerbit, atau kata kunci..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-blue-900 focus:outline-hidden"
            />
          </div>
          <select
            value={docCatFilter}
            onChange={(e) => setDocCatFilter(e.target.value as typeof docCatFilter)}
            aria-label="Filter kategori dokumen"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-900 focus:outline-hidden"
          >
            <option value="Semua">Semua Kategori</option>
            <option value="AD/ART">AD/ART</option>
            <option value="PKB">PKB</option>
            <option value="Peraturan Perusahaan">Peraturan Perusahaan</option>
            <option value="Notulen Rapat">Notulen Rapat</option>
            <option value="Formulir Advokasi">Formulir Advokasi</option>
          </select>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Tidak ada dokumen yang sesuai filter pencarian saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredDocs.map((doc) => {
              const safeAttUrl = doc.attachmentUrl ? safeHrefUrl(doc.attachmentUrl) : '#';
              const hasAttachment = safeAttUrl !== '#';
              return (
                <div key={doc.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-blue-900">
                        {doc.category}
                        {doc.status ? ` · ${doc.status}` : ''}
                      </span>
                      <span className="font-mono tabular-nums">{doc.version} · {doc.fileSize}</span>
                    </div>
                    <h2 className="mt-1.5 text-base font-bold text-slate-900">{doc.title}</h2>
                    {doc.documentNumber && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        No: {doc.documentNumber}{doc.issuer ? ` · ${doc.issuer}` : ''}
                      </p>
                    )}
                    <p className="mt-1.5 text-sm text-slate-600">{doc.summary}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
                    <span className="font-mono text-slate-500 tabular-nums">
                      {doc.effectiveDate ? `Berlaku ${doc.effectiveDate}` : `Diperbarui ${doc.updatedAt}`}
                    </span>
                    <div className="flex items-center gap-3">
                      {hasAttachment &&
                        (isProtectedDownloadUrl(doc.attachmentUrl) ? (
                          <button
                            type="button"
                            disabled={docDownloadBusyId === doc.id}
                            onClick={() => handleDownloadDoc(doc)}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {docDownloadBusyId === doc.id ? 'Mengunduh...' : 'Unduh'}
                          </button>
                        ) : (
                          <a
                            href={safeAttUrl}
                            download={/^https?:\/\//i.test(safeAttUrl) ? undefined : doc.attachmentName || `${doc.title}.pdf`}
                            target={/^https?:\/\//i.test(safeAttUrl) ? '_blank' : undefined}
                            rel={/^https?:\/\//i.test(safeAttUrl) ? 'noopener noreferrer' : undefined}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Unduh
                          </a>
                        ))}
                      <button
                        type="button"
                        onClick={() => setDocPreview(doc)}
                        className="inline-flex items-center gap-1.5 font-semibold text-blue-900 hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Baca Naskah
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {docPreview && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <div>
                  <p className="text-xs font-semibold text-blue-900">
                    {docPreview.category} · {docPreview.version}
                    {docPreview.status ? ` · ${docPreview.status}` : ''}
                  </p>
                  <h3 className="text-base font-bold text-slate-900">{docPreview.title}</h3>
                </div>
                <button type="button" onClick={() => setDocPreview(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-[75vh] overflow-y-auto p-6 space-y-4">
                {(docPreview.documentNumber || docPreview.effectiveDate || docPreview.issuer) && (
                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <span className="text-slate-500">Nomor Dokumen</span>
                      <p className="font-mono font-semibold text-slate-900">{docPreview.documentNumber || '-'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Tanggal Berlaku</span>
                      <p className="font-mono font-semibold text-slate-900">{docPreview.effectiveDate || docPreview.updatedAt}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Penerbit</span>
                      <p className="font-semibold text-slate-900">{docPreview.issuer || 'Pengurus SPM'}</p>
                    </div>
                  </div>
                )}
                <p className="text-sm text-slate-600">{docPreview.summary}</p>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 font-serif text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  {docPreview.contentPreview}
                </div>
                {previewSafeUrl !== '#' && (
                  <div className="flex justify-end pt-2">
                    {isProtectedDownloadUrl(docPreview.attachmentUrl) ? (
                      <button
                        type="button"
                        disabled={docDownloadBusyId === docPreview.id}
                        onClick={() => handleDownloadDoc(docPreview)}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {docDownloadBusyId === docPreview.id
                          ? 'Mengunduh...'
                          : docPreview.attachmentName
                            ? `Unduh ${docPreview.attachmentName}`
                            : 'Unduh Lampiran Dokumen'}
                      </button>
                    ) : (
                      <a
                        href={previewSafeUrl}
                        download={/^https?:\/\//i.test(previewSafeUrl) ? undefined : docPreview.attachmentName || `${docPreview.title}.pdf`}
                        target={/^https?:\/\//i.test(previewSafeUrl) ? '_blank' : undefined}
                        rel={/^https?:\/\//i.test(previewSafeUrl) ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-950"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {docPreview.attachmentName ? `Unduh ${docPreview.attachmentName}` : 'Unduh Lampiran Dokumen'}
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'iuran') {
    const totalPaid = workspace.myDues
      .filter((d) => d.status === 'Lunas')
      .reduce((sum, d) => sum + d.amount, 0);

    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Informasi Iuran Anggota</h1>
            <p className="text-sm text-slate-500">
              Iuran wajib bulanan sebesar Rp {workspace.settings.monthlyDuesAmount.toLocaleString('id-ID')} melalui pemotongan payroll resmi.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-5 py-3 text-right">
            <p className="text-xs text-slate-500">Total Iuran Terverifikasi</p>
            <p className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
              Rp {totalPaid.toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Periode Iuran</th>
                <th className="px-4 py-3">Metode Pembayaran</th>
                <th className="px-4 py-3">Tanggal Catat</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {workspace.myDues.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{d.period}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{d.method}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">{d.paidAt || '-'}</td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    Rp {d.amount.toLocaleString('id-ID')}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold">
                    <span className={d.status === 'Lunas' ? 'text-emerald-700' : 'text-amber-700'}>
                      {d.status}
                    </span>
                  </td>
                </tr>
              ))}
              {workspace.myDues.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    Belum ada riwayat catatan iuran pada akun Anda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // NOTIFIKASI
  const unreadCount = workspace.notifications.filter((n) => !n.readBy.includes(workspace.user.id)).length;
  const visibleNotifs = workspace.notifications.filter((n) =>
    notifFilter === 'unread' ? !n.readBy.includes(workspace.user.id) : true
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pusat Notifikasi Anggota</h1>
          <p className="text-sm text-slate-500">Pembaruan status pengaduan, pengumuman organisasi, dan jadwal voting.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setNotifFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                notifFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({workspace.notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setNotifFilter('unread')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                notifFilter === 'unread' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Belum Dibaca ({unreadCount})
            </button>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-50 disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Tandai Semua Dibaca
            </button>
          )}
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

      {visibleNotifs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {notifFilter === 'unread'
            ? 'Semua notifikasi Anda sudah dibaca.'
            : 'Belum ada notifikasi pada akun Anda saat ini.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleNotifs.map((n) => {
            const isRead = n.readBy.includes(workspace.user.id);
            return (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-xl border p-5 ${
                  isRead ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50/40'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Bell className={`mt-0.5 h-4 w-4 shrink-0 ${isRead ? 'text-slate-400' : 'text-blue-900'}`} />
                  <div>
                    <p className="font-mono text-xs text-slate-500 tabular-nums">{n.createdAt}</p>
                    <h3 className="mt-0.5 text-sm font-bold text-slate-900">{n.title}</h3>
                    <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                  </div>
                </div>
                {!isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="shrink-0 text-xs font-semibold text-blue-900 hover:underline"
                  >
                    Tandai Dibaca
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
