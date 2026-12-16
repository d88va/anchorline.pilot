// Trading-day arithmetic. `days` is a sorted list of trading dates (YYYY-MM-DD) from the Alpaca calendar.

/** Calendar-day arithmetic on YYYY-MM-DD strings (UTC, so no timezone surprises). */
export function addCalendarDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The date n trading days after `from` (counting `from` itself as day 0). Clamps to the last known day. */
export function addTradingDays(from: string, n: number, days: string[]): string {
  let idx = days.findIndex((d) => d >= from);
  if (idx === -1) return days[days.length - 1] ?? from;
  return days[Math.min(idx + n, days.length - 1)];
}

/** Whole trading days between two dates (later - earlier). */
export function tradingDaysBetween(from: string, to: string, days: string[]): number {
  const a = days.findIndex((d) => d >= from);
  const b = days.findIndex((d) => d >= to);
  if (a === -1 || b === -1) return 0;
  return b - a;
}

/**
 * Planned exit date for a position entered on `entry`:
 * entry + max_hold trading days, but never later than the last day of the pilot window
 * (the final-day exit run flattens everything).
 */
export function plannedExitDate(entry: string, maxHold: number, days: string[], windowEnd: string): string {
  const d = addTradingDays(entry, maxHold, days);
  return d > windowEnd ? windowEnd : d;
}
