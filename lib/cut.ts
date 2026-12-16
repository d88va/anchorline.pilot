// THE CUT: plain deterministic code that decides what actually gets bought, and how much.
// The LLM only supplies `strength` and a reason. It can never raise a size, bypass a cap or skip an exit.
import { ABSOLUTE_MAX_POSITION_PCT, MIN_CONVICTION_FLOOR, MIN_HOLD_DAYS, type Rules } from "./rules";
import { plannedExitDate, tradingDaysBetween } from "./calendar";

export type Candidate = {
  symbol: string;
  newsItemId: number;
  analysisId: number | null;
  sourceId: number;
  sourceName: string;
  strength: number;       // 0-1 from the analyst
  sourceTrust: number;    // 0.1-1 from the sources table
  recencyFactor: number;  // 0-1, newer news counts more
  price: number;          // last price
  sector?: string;
  reason: string;
  evidenceQuote: string;
  newsUrl: string;
};

export type Portfolio = {
  equity: number;
  cash: number;
  holdings: Record<string, number>; // symbol -> current market value of what we already hold
  openCount: number;                // open positions
};

export type CutContext = { today: string; tradingDays: string[]; windowEnd: string };
export type CutOrder = { candidate: Candidate; qty: number; notional: number; conviction: number; plannedExit: string };
export type Decision = { symbol: string; newsItemId: number; action: "order" | "skip"; reason: string };

export const MIN_PRICE = 5; // quality floor: no penny stocks

export const conviction =(c: Candidate) => c.strength * c.sourceTrust * c.recencyFactor;

export function runCut(cands: Candidate[], rules: Rules, pf: Portfolio, ctx: CutContext): { orders: CutOrder[]; decisions: Decision[] } {
  const orders: CutOrder[] = [];
  const decisions: Decision[] = [];
  const skip = (c: Candidate, reason: string) => decisions.push({ symbol: c.symbol, newsItemId: c.newsItemId, action: "skip", reason });

  // Rule 7 (late window): the position must be able to complete inside the window.
  const exit = plannedExitDate(ctx.today, rules.max_hold_trading_days, ctx.tradingDays, ctx.windowEnd);
  const canComplete = tradingDaysBetween(ctx.today, exit, ctx.tradingDays) >= MIN_HOLD_DAYS;

  const maxPct = Math.min(rules.max_position_pct, ABSOLUTE_MAX_POSITION_PCT); // outer safety limit
  const minConviction = Math.max(rules.min_conviction, MIN_CONVICTION_FLOOR);
  const cashFloor = (pf.equity * rules.min_cash_pct) / 100;

  let cashLeft = pf.cash;
  const bought = new Set<string>();

  // 1. Rank by conviction = strength x source_trust x recency (highest first).
  const ranked = [...cands].sort((a, b) => conviction(b) - conviction(a));

  for (const c of ranked) {
    const conv = conviction(c);
    const sym = c.symbol.toUpperCase();

    // 2. Hard filters, each with a plain-English reason for the decision log.
    if (!rules.trading_enabled || rules.liquidate_all) { skip(c, "Trading is switched off (or a sell-everything instruction is active) in the current rules."); continue; }
    if (!canComplete) { skip(c, `Cannot complete inside the pilot window: today ${ctx.today}, window ends ${ctx.windowEnd}.`); continue; }
    if (rules.blocked_symbols.includes(sym)) { skip(c, `${sym} is on the blocked list.`); continue; }
    if (c.sector && rules.blocked_sectors.includes(c.sector.toLowerCase())) { skip(c, `Sector "${c.sector}" is blocked.`); continue; }
    if (rules.allowed_sources.length && !rules.allowed_sources.includes(c.sourceName)) { skip(c, `Source "${c.sourceName}" is not in the allowed list.`); continue; }
    if (conv < minConviction) { skip(c, `Conviction ${conv.toFixed(2)} is below the minimum ${minConviction.toFixed(2)}.`); continue; }
    if (bought.has(sym) || (pf.holdings[sym] ?? 0) > 0) { skip(c, `Already hold ${sym}; one position per symbol.`); continue; }
    if (pf.openCount + orders.length >= rules.max_concurrent_positions) { skip(c, `At the maximum of ${rules.max_concurrent_positions} open positions.`); continue; }
    if (!(c.price > 0)) { skip(c, "No valid price."); continue; }
    if (c.price < MIN_PRICE) { skip(c, `Price $${c.price.toFixed(2)} is below the $${MIN_PRICE} minimum: very low-priced stocks are too thin and volatile for this pilot.`); continue; }

    // 3. Size: target % of equity, capped so the TOTAL holding in this symbol stays <= max %.
    const existing = pf.holdings[sym] ?? 0;
    const capRoom = (pf.equity * maxPct) / 100 - existing;
    let notional = Math.min((pf.equity * rules.target_position_pct) / 100, capRoom);

    // 4. Cash floor: never leave cash below min_cash_pct of equity after this order.
    notional = Math.min(notional, cashLeft - cashFloor);

    const qty = Math.floor(notional / c.price); // whole shares, rounded DOWN so we never exceed a limit
    if (qty < 1) { skip(c, `Not enough room under the ${maxPct}% cap / ${rules.min_cash_pct}% cash floor for even one share at $${c.price.toFixed(2)}.`); continue; }

    const cost = qty * c.price;
    cashLeft -= cost;
    bought.add(sym);
    orders.push({ candidate: c, qty, notional: cost, conviction: conv, plannedExit: exit });
    decisions.push({ symbol: sym, newsItemId: c.newsItemId, action: "order", reason: `Buy ${qty} ${sym} (~$${cost.toFixed(0)}, conviction ${conv.toFixed(2)}), planned exit ${exit}.` });
  }
  return { orders, decisions };
}
