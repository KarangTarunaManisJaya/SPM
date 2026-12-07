const JAKARTA_TIME_ZONE = 'Asia/Jakarta';

export interface JakartaNowParts {
  year: number;
  month: number;
  day: number;
  isoDate: string;
  yearMonth: string;
  isoDateTime: string;
  timeHm: string;
}

export function getJakartaNowParts(date: Date = new Date()): JakartaNowParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  const yearStr = map.year || String(date.getUTCFullYear());
  const monthStr = map.month || '01';
  const dayStr = map.day || '01';
  const hourStr = map.hour === '24' ? '00' : map.hour || '00';
  const minuteStr = map.minute || '00';
  const secondStr = map.second || '00';

  return {
    year: Number(yearStr) || date.getUTCFullYear(),
    month: Number(monthStr) || 1,
    day: Number(dayStr) || 1,
    isoDate: `${yearStr}-${monthStr}-${dayStr}`,
    yearMonth: `${yearStr}-${monthStr}`,
    isoDateTime: `${yearStr}-${monthStr}-${dayStr} ${hourStr}:${minuteStr}:${secondStr}`,
    timeHm: `${hourStr}:${minuteStr}`,
  };
}

export function todayJakartaIso(date: Date = new Date()): string {
  return getJakartaNowParts(date).isoDate;
}

export function currentJakartaYear(date: Date = new Date()): number {
  return getJakartaNowParts(date).year;
}

export function currentJakartaYearMonth(date: Date = new Date()): string {
  return getJakartaNowParts(date).yearMonth;
}

export function shiftJakartaDaysIso(days: number, baseDate: Date = new Date()): string {
  const { year, month, day } = getJakartaNowParts(baseDate);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatJakartaTimeHm(date: Date = new Date()): string {
  return getJakartaNowParts(date).timeHm;
}

export function formatJakartaTimestampWib(date: Date = new Date()): string {
  const p = getJakartaNowParts(date);
  return `${p.isoDate} ${p.timeHm} WIB`;
}

export function diffCalendarDaysFromIso(
  earlierIso: string,
  laterIso: string = todayJakartaIso()
): number | null {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})/.exec(earlierIso.trim());
  const m2 = /^(\d{4})-(\d{2})-(\d{2})/.exec(laterIso.trim());
  if (!m1 || !m2) return null;
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  if (Number.isNaN(t1) || Number.isNaN(t2)) return null;
  return Math.floor((t2 - t1) / 86_400_000);
}
