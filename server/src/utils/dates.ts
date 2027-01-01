// Calendar-date helpers. User-entered dates are stored as UTC midnight, so all
// day arithmetic here is done in UTC.

const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDay(date: Date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Today's date in India, as UTC midnight like every stored date. */
export function todayInIndia(now: Date = new Date()): Date {
  return startOfDay(new Date(now.getTime() + 5.5 * 60 * 60 * 1000));
}

/** Whole calendar days from `from` to `to` (negative when `to` is in the past). */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

/** Date for a day-of-month, clamped to the month's length. `month` is 1-12 and may overflow. */
export function dayInMonth(year: number, month: number, day: number): Date {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(day, lastDay)));
}

/** Adds months, landing on `anchorDay` where the month is long enough. */
export function addMonths(date: Date, months: number, anchorDay = date.getUTCDate()): Date {
  return dayInMonth(date.getUTCFullYear(), date.getUTCMonth() + 1 + months, anchorDay);
}

/** The date a series starting at `base` and repeating every `stepMonths` falls on in a month, if any. */
export function occurrenceInMonth(
  base: Date,
  stepMonths: number,
  month: number,
  year: number,
  anchorDay = base.getUTCDate(),
): Date | null {
  const diff = year * 12 + month - (base.getUTCFullYear() * 12 + base.getUTCMonth() + 1);
  if (diff < 0 || diff % stepMonths !== 0) return null;
  return dayInMonth(year, month, anchorDay);
}

/** Indian fiscal year (April–March) label, e.g. "2025-26". */
export function getFiscalYear(month: number, year: number): string {
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String(start + 1).slice(2)}`;
}
