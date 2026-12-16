// The pilot window and targets. Dates can be overridden by env for rehearsals; defaults are the brief's window.
export const WINDOW = {
  start: process.env.PILOT_START ?? "2026-12-14",
  end: process.env.PILOT_END ?? "2026-12-18",
};
export const TARGET_TRADES = 20;
export const DAILY_PACE = 4; // 20 trades over 5 days
