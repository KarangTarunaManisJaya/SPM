import React, { useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, List, MapPin, Users, Check, Download, ExternalLink } from 'lucide-react';
import { EventCategory, PublicUser, UnionEvent } from '../../types/spm';
import { api } from '../../lib/api';
import { buildGoogleCalendarUrl, downloadIcsFile } from '../../lib/calendarExport';
import { currentJakartaYearMonth, todayJakartaIso } from '../../lib/jakartaTime';

interface EventsPageProps {
  events: UnionEvent[];
  currentUser: PublicUser | null;
  onEventUpdated: (evt: UnionEvent) => void;
  onOpenAuth: () => void;
}

const EVENT_CATEGORIES: ('Semua' | EventCategory)[] = [
  'Semua',
  'Rapat Anggota',
  'Rapat Pengurus',
  'Musyawarah',
  'Pendidikan dan Pelatihan',
  'Kegiatan Sosial',
  'Aksi Organisasi',
];

const ID_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function parseYearMonth(ym: string): [number, number] {
  const match = /^(\d{4})-(\d{2})$/.exec((ym || '').trim());
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    if (y >= 1970 && y <= 2200 && m >= 1 && m <= 12) {
      return [y, m];
    }
  }
  const [fallbackY, fallbackM] = currentJakartaYearMonth().split('-').map(Number);
  return [fallbackY || 2026, fallbackM || 1];
}

function shiftCalMonth(ym: string, delta: number): string {
  const [y, m] = parseYearMonth(ym);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatCalMonthLabel(ym: string): string {
  const [y, m] = parseYearMonth(ym);
  return `${ID_MONTHS[m - 1] || String(m).padStart(2, '0')} ${y}`;
}

export const EventsPage: React.FC<EventsPageProps> = ({
  events,
  currentUser,
  onEventUpdated,
  onOpenAuth,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [catFilter, setCatFilter] = useState<'Semua' | EventCategory>('Semua');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const todayJakarta = todayJakartaIso();
  const rawDefaultMonth = events[0]?.date?.slice(0, 7) || currentJakartaYearMonth();
  const [defaultYear, defaultMonthNum] = parseYearMonth(rawDefaultMonth);
  const [calMonth, setCalMonth] = useState<string>(
    `${defaultYear}-${String(defaultMonthNum).padStart(2, '0')}`
  );

  const filteredEvents = events.filter((e) => catFilter === 'Semua' || e.category === catFilter);

  const handleMemberRegister = async (evt: UnionEvent) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await api.registerEvent(evt.id);
      onEventUpdated(res.event);
      setFeedback({ type: 'ok', text: `Anda berhasil terdaftar pada "${evt.title}".` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mendaftar kegiatan.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMemberUnregister = async (evt: UnionEvent) => {
    if (!currentUser) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await api.unregisterEvent(evt.id);
      onEventUpdated(res.event);
      setFeedback({ type: 'ok', text: `Pendaftaran Anda pada "${evt.title}" telah dibatalkan.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal membatalkan pendaftaran.' });
    } finally {
      setSubmitting(false);
    }
  };

  const [calYearNum, calMonthNum] = parseYearMonth(calMonth);
  const normalizedCalMonth = `${calYearNum}-${String(calMonthNum).padStart(2, '0')}`;
  const daysInMonth = new Date(Date.UTC(calYearNum, calMonthNum, 0)).getUTCDate();
  const jsWeekday = new Date(Date.UTC(calYearNum, calMonthNum - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const startDayOffset = (jsWeekday + 6) % 7; // Convert to Monday=0..Sunday=6

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-6 py-12">
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-blue-900">Jadwal & Partisipasi Anggota</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Agenda Kegiatan & Kalender Organisasi
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
            Rapat anggota, rapat pengurus, musyawarah, pendidikan pelatihan, kegiatan sosial, dan aksi solidaritas. Pendaftaran peserta khusus bagi anggota SPM yang telah login.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            disabled={filteredEvents.length === 0}
            onClick={() => {
              downloadIcsFile(filteredEvents, 'agenda-kegiatan-spm.ics');
              setFeedback({
                type: 'ok',
                text: `Berhasil mengekspor ${filteredEvents.length} agenda ke format iCal (.ics).`,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor iCal (.ics)
          </button>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Daftar Agenda
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'calendar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Kalender Kegiatan
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        {EVENT_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              catFilter === cat
                ? 'border-blue-900 bg-blue-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {viewMode === 'list' ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {filteredEvents.map((evt) => {
            const count = evt.registeredUserIds.length + evt.registeredGuests.length;
            const isRegistered = currentUser ? evt.registeredUserIds.includes(currentUser.id) : false;
            const isFull = evt.status === 'penuh' || count >= evt.quota;
            const isClosed = evt.status === 'selesai';
            const isDeadlinePassed = Boolean(
              evt.registrationDeadline && evt.registrationDeadline < todayJakarta
            );

            return (
              <div
                key={evt.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-blue-900">{evt.category}</span>
                    <span className="font-mono tabular-nums">
                      {count} / {evt.quota} Terdaftar
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">{evt.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{evt.description}</p>

                  <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    <p className="flex items-center gap-2">
                      <CalendarIcon className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-mono tabular-nums">{evt.date}</span>
                      <span>· {evt.time}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span>{evt.location}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Users className="h-3.5 w-3.5" />
                      Sisa kuota: <span className="font-mono tabular-nums">{Math.max(0, evt.quota - count)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        downloadIcsFile([evt], `agenda-${evt.id}.ics`);
                        setFeedback({ type: 'ok', text: `File iCal untuk "${evt.title}" berhasil diunduh.` });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Download className="h-3 w-3" />
                      .ics
                    </button>
                    <a
                      href={buildGoogleCalendarUrl(evt)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-blue-900 hover:bg-blue-50"
                    >
                      Google Calendar
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {isRegistered ? (
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <Check className="h-4 w-4" />
                        Terdaftar
                      </span>
                      {!isClosed && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleMemberUnregister(evt)}
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Batalkan
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isFull || isClosed || isDeadlinePassed || submitting}
                      onClick={() => (currentUser ? handleMemberRegister(evt) : onOpenAuth())}
                      className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-950 disabled:bg-slate-300"
                    >
                      {isClosed
                        ? 'Kegiatan Selesai'
                        : isDeadlinePassed
                          ? 'Pendaftaran Ditutup'
                          : isFull
                            ? 'Kuota Penuh'
                            : currentUser
                              ? 'Daftar Peserta'
                              : 'Login untuk Mendaftar'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">
              Kalender Kegiatan · {formatCalMonthLabel(normalizedCalMonth)}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCalMonth((prev) => shiftCalMonth(prev, -1))}
                aria-label="Bulan sebelumnya"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => setCalMonth((prev) => shiftCalMonth(prev, 1))}
                aria-label="Bulan berikutnya"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 pb-2 text-center text-xs font-semibold text-slate-500">
            <div>Sen</div>
            <div>Sel</div>
            <div>Rab</div>
            <div>Kam</div>
            <div>Jum</div>
            <div>Sab</div>
            <div>Min</div>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-2">
            {Array.from({ length: startDayOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-24 rounded-lg bg-slate-50/60" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateStr = `${normalizedCalMonth}-${String(day).padStart(2, '0')}`;
              const dayEvents = filteredEvents.filter((e) => e.date === dateStr);

              return (
                <div
                  key={dateStr}
                  className={`min-h-24 rounded-lg border p-2 ${
                    dayEvents.length > 0 ? 'border-blue-200 bg-blue-50/40' : 'border-slate-100 bg-white'
                  }`}
                >
                  <p className="font-mono text-xs font-semibold text-slate-700 tabular-nums">{day}</p>
                  <div className="mt-1.5 space-y-1">
                    {dayEvents.map((ev) => {
                      const count = ev.registeredUserIds.length + ev.registeredGuests.length;
                      const isRegistered = currentUser ? ev.registeredUserIds.includes(currentUser.id) : false;
                      const isFull = ev.status === 'penuh' || count >= ev.quota;
                      const isClosed = ev.status === 'selesai';
                      const isDeadlinePassed = Boolean(
                        ev.registrationDeadline && ev.registrationDeadline < todayJakarta
                      );
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            if (!currentUser) {
                              onOpenAuth();
                              return;
                            }
                            if (isRegistered) {
                              setFeedback({
                                type: 'ok',
                                text: `Anda sudah terdaftar pada agenda "${ev.title}" (${ev.date} · ${ev.time}).`,
                              });
                              return;
                            }
                            if (isClosed) {
                              setFeedback({
                                type: 'err',
                                text: `Pendaftaran untuk agenda "${ev.title}" sudah ditutup.`,
                              });
                              return;
                            }
                            if (isDeadlinePassed) {
                              setFeedback({
                                type: 'err',
                                text: `Batas waktu pendaftaran untuk agenda "${ev.title}" sudah berakhir.`,
                              });
                              return;
                            }
                            if (isFull) {
                              setFeedback({
                                type: 'err',
                                text: `Kuota peserta untuk agenda "${ev.title}" sudah penuh.`,
                              });
                              return;
                            }
                            handleMemberRegister(ev);
                          }}
                          className={`block w-full truncate rounded px-1.5 py-1 text-left text-[11px] font-medium text-white ${
                            isRegistered
                              ? 'bg-emerald-700 hover:bg-emerald-800'
                              : isFull || isClosed || isDeadlinePassed
                                ? 'bg-slate-500 hover:bg-slate-600'
                                : 'bg-blue-900 hover:bg-blue-950'
                          }`}
                          title={`${ev.title} (${ev.time})${isRegistered ? ' · Terdaftar' : isClosed ? ' · Ditutup' : isDeadlinePassed ? ' · Batas Daftar Lewat' : isFull ? ' · Penuh' : ''}`}
                        >
                          {isRegistered ? `✓ ${ev.title}` : ev.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
