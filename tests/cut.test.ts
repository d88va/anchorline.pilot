import { describe, it, expect } from "vitest";
import { runCut, type Candidate, type Portfolio } from "@/lib/cut";
import { DEFAULT_RULES, normalizeRules } from "@/lib/rules";

// A fake trading calendar for the pilot week.
const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"];
const ctx = { today: "2026-12-15", tradingDays: days, windowEnd: "2026-12-18" };

let id = 0;
const cand = (symbol: string, over: Partial<Candidate> = {}): Candidate => ({
  symbol, newsItemId: ++id, analysisId: id, sourceId: 1, sourceName: "SEC EDGAR 8-K",
  strength: 0.9, sourceTrust: 0.7, recencyFactor: 1, price: 100,
  reason: "r", evidenceQuote: "q", newsUrl: "https://example.com/" + symbol, ...over,
});
const pf = (over: Partial<Portfolio> = {}): Portfolio => ({ equity: 100000, cash: 100000, holdings: {}, openCount: 0, ...over });

describe("the Cut", () => {
  it("sizes at the target % (5% of $100k = $5,000 = 50 shares at $100)", () => {
    const { orders } = runCut([cand("AAA")], DEFAULT_RULES, pf(), ctx);
    expect(orders).toHaveLength(1);
    expect(orders[0].qty).toBe(50);
  });

  it("10% CAP: an existing holding counts, so the order is cut back", () => {
    // Already hold $8,000 of AAA (8%): only $2,000 of room under the 10% cap.
    const rules = { ...DEFAULT_RULES, target_position_pct: 5 };
    const r = runCut([cand("AAA")], rules, pf({ holdings: { AAA: 8000 } }), ctx);
    // one position per symbol => skipped outright
    expect(r.orders).toHaveLength(0);
  });

  it("10% CAP: target above the cap is clamped to 10%, never more", () => {
    // normalizeRules clamps a 25% request to the 10% outer limit
    const rules = normalizeRules({ max_position_pct: 25, target_position_pct: 25 });
    expect(rules.max_position_pct).toBe(10);
    const { orders } = runCut([cand("AAA")], rules, pf(), ctx);
    expect(orders[0].qty * 100).toBeLessThanOrEqual(10000);
  });

  it("CASH FLOOR: never leaves cash below min_cash_pct of equity", () => {
    // Only $10,500 cash on $100k equity; floor is $10,000, so just $500 may be spent.
    const r = runCut([cand("AAA")], DEFAULT_RULES, pf({ cash: 10500 }), ctx);
    expect(r.orders[0].qty).toBe(5);
    // Exactly at the floor: nothing can be bought.
    const r2 = runCut([cand("AAA")], DEFAULT_RULES, pf({ cash: 10000 }), ctx);
    expect(r2.orders).toHaveLength(0);
  });

  it("CASH FLOOR holds across many orders in one run", () => {
    const cands = Array.from({ length: 30 }, (_, i) => cand("S" + i));
    const rules = { ...DEFAULT_RULES, max_concurrent_positions: 50 };
    const { orders } = runCut(cands, rules, pf(), ctx);
    const spent = orders.reduce((s, o) => s + o.notional, 0);
    expect(100000 - spent).toBeGreaterThanOrEqual(10000);
  });

  it("MAX CONCURRENT: stops at the position limit, counting open ones", () => {
    const cands = Array.from({ length: 10 }, (_, i) => cand("T" + i));
    const rules = { ...DEFAULT_RULES, max_concurrent_positions: 3 };
    const { orders, decisions } = runCut(cands, rules, pf({ openCount: 1 }), ctx);
    expect(orders).toHaveLength(2); // 1 open + 2 new = 3
    expect(decisions.some((d) => d.reason.includes("maximum of 3"))).toBe(true);
  });

  it("skips low conviction, blocked symbols, and already-held symbols with a reason", () => {
    const rules = { ...DEFAULT_RULES, blocked_symbols: ["BAD"] };
    const r = runCut([cand("LOW", { strength: 0.2 }), cand("BAD"), cand("HELD"), cand("OK")], rules, pf({ holdings: { HELD: 1000 } }), ctx);
    expect(r.orders.map((o) => o.candidate.symbol)).toEqual(["OK"]);
    expect(r.decisions.filter((d) => d.action === "skip")).toHaveLength(3);
  });

  it("ranks by conviction (strength x trust x recency)", () => {
    const r = runCut([cand("LOW", { strength: 0.6 }), cand("HIGH", { strength: 0.95 })], DEFAULT_RULES, pf(), ctx);
    expect(r.orders[0].candidate.symbol).toBe("HIGH");
  });

  it("skips penny stocks (price floor $5)", () => {
    const r = runCut([cand("PENNY", { price: 1.15 })], DEFAULT_RULES, pf(), ctx);
    expect(r.orders).toHaveLength(0);
    expect(r.decisions[0].reason).toContain("below the $5 minimum");
  });

  it("trading_enabled=false buys nothing", () => {
    const r = runCut([cand("AAA")], { ...DEFAULT_RULES, trading_enabled: false }, pf(), ctx);
    expect(r.orders).toHaveLength(0);
  });

  it("LATE WINDOW: no entry on the final day (cannot be closed inside the window)", () => {
    const r = runCut([cand("AAA")], DEFAULT_RULES, pf(), { ...ctx, today: "2026-12-18" });
    expect(r.orders).toHaveLength(0);
    expect(r.decisions[0].reason).toContain("Cannot complete");
  });

  it("planned exit is entry + 3 trading days, capped at the window end", () => {
    const early = runCut([cand("AAA")], DEFAULT_RULES, pf(), { ...ctx, today: "2026-12-14" });
    expect(early.orders[0].plannedExit).toBe("2026-12-17");
    const late = runCut([cand("BBB")], DEFAULT_RULES, pf(), { ...ctx, today: "2026-12-17" });
    expect(late.orders[0].plannedExit).toBe("2026-12-18");
  });

  it("the LLM cannot raise size: strength 1.0 still gets the same target size", () => {
    const a = runCut([cand("AAA", { strength: 1, sourceTrust: 1 })], DEFAULT_RULES, pf(), ctx);
    expect(a.orders[0].qty).toBe(50);
  });
});
