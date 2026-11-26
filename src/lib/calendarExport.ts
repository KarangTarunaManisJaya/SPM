import { UnionEvent } from '../types/spm';

interface ParsedEventWindow {
  startLocal: string; // YYYYMMDDTHHMMSS
  endLocal: string;   // YYYYMMDDTHHMMSS
  startUtc: string;   // YYYYMMDDTHHMMSSZ
  endUtc: string;     // YYYYMMDDTHHMMSSZ
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcCompact(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}T` +
    `${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

function formatLocalCompact(dateStr: string, hour: number, minute: number): string {
  const cleanDate = dateStr.replace(/[^0-9]/g, '').slice(0, 8);
  return `${cleanDate}T${pad2(hour)}${pad2(minute)}00`;
}

function formatWibCompact(utcDate: Date): string {
  const wib = new Date(utcDate.getTime() + 7 * 60 * 60 * 1000);
  return (
    `${wib.getUTCFullYear()}` +
    `${pad2(wib.getUTCMonth() + 1)}` +
    `${pad2(wib.getUTCDate())}T` +
    `${pad2(wib.getUTCHours())}` +
    `${pad2(wib.getUTCMinutes())}` +
    `${pad2(wib.getUTCSeconds())}`
  );
}

export function parseEventWindow(event: UnionEvent): ParsedEventWindow {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(event.date) ? event.date : '2026-11-28';
  const timeMatches = Array.from(event.time.matchAll(/(\d{1,2})[:.](\d{2})/g));

  let startHour = 9;
  let startMinute = 0;
  let endHour = 11;
  let endMinute = 0;

  if (timeMatches.length >= 1) {
    startHour = Math.min(23, Math.max(0, Number(timeMatches[0][1])));
    startMinute = Math.min(59, Math.max(0, Number(timeMatches[0][2])));
  }

  if (timeMatches.length >= 2) {
    endHour = Math.min(23, Math.max(0, Number(timeMatches[1][1])));
    endMinute = Math.min(59, Math.max(0, Number(timeMatches[1][2])));
  } else {
    endHour = Math.min(23, startHour + 2);
    endMinute = startMinute;
  }

  // Construct dates in WIB (+07:00)
  const startIso = `${datePart}T${pad2(startHour)}:${pad2(startMinute)}:00+07:00`;
  const startDate = new Date(startIso);

  let endDate = new Date(`${datePart}T${pad2(endHour)}:${pad2(endMinute)}:00+07:00`);
  if (endDate.getTime() <= startDate.getTime()) {
    endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
  }

  return {
    startLocal: formatLocalCompact(datePart, startHour, startMinute),
    endLocal: formatWibCompact(endDate),
    startUtc: formatUtcCompact(startDate),
    endUtc: formatUtcCompact(endDate),
  };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildGoogleCalendarUrl(event: UnionEvent): string {
  const win = parseEventWindow(event);
  const details = `[${event.category}] ${event.description}\n\nJadwal: ${event.date} (${event.time})\nPenyelenggara: SPM Farmasi`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${win.startLocal}/${win.endLocal}`,
    ctz: 'Asia/Jakarta',
    details,
    location: event.location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function generateIcsContent(
  events: UnionEvent[],
  calendarName = 'Agenda Kegiatan SPM Farmasi'
): string {
  const stamp = formatUtcCompact(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SPM Farmasi//Sistem Informasi Serikat Pekerja//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Jakarta',
  ];

  for (const ev of events) {
    const win = parseEventWindow(ev);
    const description = `[${ev.category}] ${ev.description} (Waktu: ${ev.time})`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@spmfarmasi.or.id`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${win.startUtc}`,
      `DTEND:${win.endUtc}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `LOCATION:${escapeIcsText(ev.location)}`,
      `CATEGORIES:${escapeIcsText(ev.category)}`,
      'STATUS:CONFIRMED',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(
  events: UnionEvent[],
  filename = 'agenda-spm-farmasi.ics'
): void {
  if (events.length === 0) return;
  const icsContent = generateIcsContent(events);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
