/** Datumshelfer. Kalendertage werden als ISO-String "YYYY-MM-DD" behandelt (keine Zeitzonen-Fallen). */

export const DEFAULT_TIMEZONE = "Europe/Vienna";

export function localDateString(timeZone: string = DEFAULT_TIMEZONE, date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
}

export function localHour(timeZone: string = DEFAULT_TIMEZONE, date: Date = new Date()): number {
  const text = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hour12: false }).format(date);
  return Number(text) % 24;
}

function toUtc(iso: string): number {
  return Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}

export function addDays(iso: string, days: number): string {
  return new Date(toUtc(iso) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Anzahl Tage von `from` bis `to` (positiv, wenn `to` später liegt). */
export function diffDays(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = toUtc(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** 0 = Montag … 6 = Sonntag */
export function weekdayIndex(iso: string): number {
  return (new Date(toUtc(iso)).getUTCDay() + 6) % 7;
}

const WEEKDAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;
const WEEKDAYS_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;
const MONTHS = ["Jän.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."] as const;

export function weekdayShort(iso: string): string {
  return WEEKDAYS_SHORT[weekdayIndex(iso)] ?? "";
}

export function formatDateLong(iso: string): string {
  const day = Number(iso.slice(8, 10));
  const month = MONTHS[Number(iso.slice(5, 7)) - 1] ?? "";
  return `${WEEKDAYS_LONG[weekdayIndex(iso)]}, ${day}. ${month} ${iso.slice(0, 4)}`;
}

export function formatDateShort(iso: string): string {
  const day = Number(iso.slice(8, 10));
  const month = MONTHS[Number(iso.slice(5, 7)) - 1] ?? "";
  return `${day}. ${month}`;
}

/** „heute“, „morgen“, „in 5 Tagen“, „vor 2 Tagen“ */
export function relativeDay(iso: string, today: string): string {
  const d = diffDays(today, iso);
  if (d === 0) return "heute";
  if (d === 1) return "morgen";
  if (d === -1) return "gestern";
  if (d > 1) return `in ${d} Tagen`;
  return `vor ${Math.abs(d)} Tagen`;
}

export function formatDateTime(isoTimestamp: string, timeZone: string = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("de-AT", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoTimestamp));
}

export function greetingForHour(hour: number): string {
  if (hour < 5) return "Noch wach";
  if (hour < 11) return "Guten Morgen";
  if (hour < 14) return "Mahlzeit";
  if (hour < 18) return "Hallo";
  if (hour < 22) return "Guten Abend";
  return "Schön, dass du noch da bist";
}

/** UTC-Zeitpunkt, an dem in der Zeitzone der heutige Kalendertag begonnen hat. */
export function startOfLocalDay(timeZone: string = DEFAULT_TIMEZONE, now: Date = new Date()): Date {
  const date = localDateString(timeZone, now);
  let offsetMs = 0;
  try {
    const wall = new Date(now.toLocaleString("en-US", { timeZone }));
    const utc = new Date(now.toLocaleString("en-US", { timeZone: "UTC" }));
    offsetMs = wall.getTime() - utc.getTime();
  } catch {
    offsetMs = 0;
  }
  return new Date(Date.parse(`${date}T00:00:00.000Z`) - offsetMs);
}
