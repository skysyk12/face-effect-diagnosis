/**
 * Single source of truth for date handling. The Python-era code had three
 * hand-rolled date formatters (quicklog, sync-inbox, images EXIF); all new
 * code must use these helpers instead of formatting dates inline.
 *
 * All helpers use the server's local timezone, matching the original app's
 * behavior (single-user personal app).
 */

/** Local-timezone YYYY-MM-DD for a Date (defaults to now). */
export function toDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Today's date as YYYY-MM-DD. */
export function todayStr(): string {
  return toDateStr();
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

/** Chinese weekday label, e.g. "周一". */
export function weekdayLabel(d: Date = new Date()): string {
  return WEEKDAYS[d.getDay()];
}

/** True if the string is a valid YYYY-MM-DD (calendar-valid, not just regex). */
export function isDateStr(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(`${s}T00:00:00`);
  return !Number.isNaN(date.getTime()) && toDateStr(date) === s;
}

/** Date object from YYYY-MM-DD (local midnight), or null if invalid. */
export function parseDateStr(s: string): Date | null {
  if (!isDateStr(s)) return null;
  return new Date(`${s}T00:00:00`);
}

/** The date N days before the given date string, as YYYY-MM-DD. */
export function daysBefore(s: string, n: number): string {
  const d = parseDateStr(s);
  if (!d) return s;
  d.setDate(d.getDate() - n);
  return toDateStr(d);
}
