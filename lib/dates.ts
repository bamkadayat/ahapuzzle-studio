/**
 * Every date shown to the user goes through these helpers with an explicit
 * time zone, so the server's own zone never leaks into the UI.
 */
const LOCALE = "en-US";

export function formatDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone, dateStyle: "medium" }).format(date);
}

export function formatTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone, timeStyle: "short" }).format(date);
}

export function formatDateTime(date: Date, timeZone: string): string {
  return `${formatDate(date, timeZone)}, ${formatTime(date, timeZone)}`;
}

/** Calendar day in the given zone, as YYYY-MM-DD. */
export function dayKey(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Months are written YYYY-MM. Returns undefined for anything else. */
export function parseMonth(input: unknown): string | undefined {
  return typeof input === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(input) ? input : undefined;
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export function monthLabel(month: string, style: "short" | "long" = "long"): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", month: style, year: "numeric" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

export function dayLabel(key: string): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", dateStyle: "full" }).format(
    new Date(`${key}T00:00:00Z`),
  );
}

/** Weeks of the month, Monday first. Days outside the month are null. */
export function monthWeeks(month: string): (string | null)[][] {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Minutes the zone is ahead of UTC at one moment. */
function offsetMinutes(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const local = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((local - at) / 60_000);
}

/** The moment a calendar day starts in a zone. */
export function startOfDay(key: string, timeZone: string): Date {
  const midnight = Date.parse(`${key}T00:00:00Z`);
  const guess = midnight - offsetMinutes(midnight, timeZone) * 60_000;
  // The offset can differ between the two moments when clocks change that day.
  return new Date(midnight - offsetMinutes(guess, timeZone) * 60_000);
}

/** From the first moment of a month up to, but not including, the next one. */
export function monthRange(month: string, timeZone: string): { from: Date; to: Date } {
  return { from: startOfDay(`${month}-01`, timeZone), to: startOfDay(`${shiftMonth(month, 1)}-01`, timeZone) };
}

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * The moment a wall-clock time, as a date-time field gives it ("2026-12-20T18:00"),
 * happens in a zone. Null for text that isn't such a time, or a time the clocks
 * skip when they go forward.
 */
export function zonedMoment(local: string, timeZone: string): Date | null {
  const m = LOCAL_INPUT.exec(local);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (Number.isNaN(asUtc) || new Date(asUtc).toISOString().slice(0, 16) !== `${local}`) return null;
  const guess = asUtc - offsetMinutes(asUtc, timeZone) * 60_000;
  const moment = asUtc - offsetMinutes(guess, timeZone) * 60_000;
  return localInput(new Date(moment), timeZone) === local ? new Date(moment) : null;
}

/** A moment as a date-time field shows it in a zone, such as "2026-12-20T18:00". */
export function localInput(at: Date, timeZone: string): string {
  const local = at.getTime() + offsetMinutes(at.getTime(), timeZone) * 60_000;
  return new Date(local).toISOString().slice(0, 16);
}
