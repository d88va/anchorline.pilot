/**
 * A Postgres `date` column comes back from the driver as a JavaScript Date at LOCAL midnight (not a string).
 * This turns either form into a plain "YYYY-MM-DD" string without shifting the day.
 */
export function dateStr(x: unknown): string {
  if (x instanceof Date) {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  }
  return String(x).slice(0, 10);
}
