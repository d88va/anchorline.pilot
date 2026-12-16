// Rules are data (a versioned DB row), never hardcoded. The constants below are the OUTER safety limits.
export const ABSOLUTE_MAX_POSITION_PCT = 10; // brief: no single stock above 10%, ever
export const MIN_HOLD_DAYS = 1;              // a position is held at least one trading day
export const MIN_CONVICTION_FLOOR = 0.2;     // pace pressure may never push min_conviction below this

export type Rules = {
  max_position_pct: number;
  target_position_pct: number;
  min_cash_pct: number;
  max_hold_trading_days: number;
  max_concurrent_positions: number;
  min_conviction: number;
  blocked_symbols: string[];
  blocked_sectors: string[];
  allowed_sources: string[]; // empty = all sources allowed
  trading_enabled: boolean;
  liquidate_all: boolean;    // "sell everything": the next exit run closes every position
  extra_notes: string;
};

export const DEFAULT_RULES: Rules = {
  max_position_pct: 10,
  target_position_pct: 5,
  min_cash_pct: 10,
  max_hold_trading_days: 3,
  max_concurrent_positions: 12,
  min_conviction: 0.35,
  blocked_symbols: [],
  blocked_sectors: [],
  allowed_sources: [],
  trading_enabled: true,
  liquidate_all: false,
  extra_notes: "",
};

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/**
 * Turns any stored/patched rules into a safe, complete Rules object.
 * Without `karthikOverride` rules may only TIGHTEN inside the outer limits (3-day hold, 10% cash floor).
 * With a sender-verified instruction from Karthik, hold days and cash floor may loosen,
 * but the 10% single-stock ceiling is never exceeded.
 */
export function normalizeRules(raw: Partial<Rules>, opts: { karthikOverride?: boolean } = {}): Rules {
  const o = !!opts.karthikOverride;
  const max_position_pct = clamp(num(raw.max_position_pct, DEFAULT_RULES.max_position_pct), 0.5, ABSOLUTE_MAX_POSITION_PCT);
  return {
    max_position_pct,
    target_position_pct: clamp(num(raw.target_position_pct, DEFAULT_RULES.target_position_pct), 0.5, max_position_pct),
    min_cash_pct: clamp(num(raw.min_cash_pct, DEFAULT_RULES.min_cash_pct), o ? 1 : DEFAULT_RULES.min_cash_pct, 90),
    max_hold_trading_days: Math.round(clamp(num(raw.max_hold_trading_days, 3), MIN_HOLD_DAYS, o ? 10 : 3)),
    max_concurrent_positions: Math.round(clamp(num(raw.max_concurrent_positions, 12), 1, 50)),
    min_conviction: clamp(num(raw.min_conviction, DEFAULT_RULES.min_conviction), MIN_CONVICTION_FLOOR, 1),
    blocked_symbols: strs(raw.blocked_symbols).map((s) => s.toUpperCase()).filter((s) => /^[A-Z.]{1,6}$/.test(s)),
    blocked_sectors: strs(raw.blocked_sectors).map((s) => s.toLowerCase()),
    allowed_sources: strs(raw.allowed_sources),
    trading_enabled: raw.trading_enabled !== false,
    liquidate_all: raw.liquidate_all === true,
    extra_notes: typeof raw.extra_notes === "string" ? raw.extra_notes.slice(0, 2000) : "",
  };
}
