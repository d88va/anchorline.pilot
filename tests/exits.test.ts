import { describe, it, expect } from "vitest";
import { planExits } from "@/lib/exits";
import { DEFAULT_RULES } from "@/lib/rules";
import { addTradingDays, plannedExitDate } from "@/lib/calendar";
import { claimRun, memoryRunStore } from "@/lib/runs";
import { computePnl, clientOrderId } from "@/lib/ledger";

// Fake dates, with a weekend gap to prove "trading days" skip non-trading days.
const days = ["2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"];
const base = { rules: DEFAULT_RULES, equity: 100000, windowEnd: "2026-12-18", tradingDays: days };
const trade = (over = {}) => ({ id: 1, symbol: "AAA", qty: 50, entryDate: "2026-12-11", plannedExitDate: "2026-12-16", ...over });

describe("3-day deadline", () => {
  it("counts trading days, skipping the weekend", () => {
    expect(addTradingDays("2026-12-11", 3, days)).toBe("2026-12-16"); // Fri + 3 trading days (Mon, Tue, Wed) = Wed
    expect(plannedExitDate("2026-12-16", 3, days, "2026-12-18")).toBe("2026-12-18"); // capped at window end
  });

  it("does not exit before the deadline", () => {
    const a = planExits({ ...base, today: "2026-12-14", trades: [trade()], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(a).toHaveLength(0);
  });

  it("closes on the deadline day", () => {
    const a = planExits({ ...base, today: "2026-12-16", trades: [trade()], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(a).toHaveLength(1);
    expect(a[0].kind).toBe("close");
    expect(a[0].reason).toContain("Hold limit");
  });

  it("a position can never be held longer than 3 trading days, even if the stored deadline is later", () => {
    const a = planExits({ ...base, today: "2026-12-16", trades: [trade({ plannedExitDate: "2026-12-18" })], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(a[0]?.kind).toBe("close");
  });

  it("tightened hold rule (2 days) applies to already-open trades", () => {
    const rules = { ...DEFAULT_RULES, max_hold_trading_days: 2 };
    const a = planExits({ ...base, rules, today: "2026-12-15", trades: [trade()], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(a[0]?.kind).toBe("close"); // entry Fri 11 Dec + 2 trading days = Tue 15 Dec
  });

  it("FINAL DAY flattens everything", () => {
    const a = planExits({ ...base, today: "2026-12-18", trades: [trade({ plannedExitDate: "2026-12-18", entryDate: "2026-12-17" })], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(a[0].reason).toContain("Final day");
  });

  it("closes positions in a newly blocked symbol and honours 'sell everything'", () => {
    const blocked = planExits({ ...base, rules: { ...DEFAULT_RULES, blocked_symbols: ["AAA"] }, today: "2026-12-14", trades: [trade()], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(blocked[0].reason).toContain("blocked");
    const all = planExits({ ...base, rules: { ...DEFAULT_RULES, liquidate_all: true }, today: "2026-12-14", trades: [trade()], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(all[0].kind).toBe("close");
  });
});

describe("drift trim (10% cap)", () => {
  it("sells down a holding that grew past 10% of the portfolio", () => {
    // 150 shares at $100 = $15,000 = 15% of $100k. Cap is $10,000, so sell 50.
    const a = planExits({ ...base, today: "2026-12-14", trades: [trade({ qty: 150 })], positions: [{ symbol: "AAA", qty: 150, price: 100 }] });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: "trim", qty: 50 });
    expect(a[0].reason).toContain("Cap trim");
  });
  it("leaves a holding under the cap alone", () => {
    const a = planExits({ ...base, today: "2026-12-14", trades: [trade()], positions: [{ symbol: "AAA", qty: 50, price: 100 }] });
    expect(a).toHaveLength(0);
  });
});

describe("idempotency", () => {
  it("a duplicate cron fire for the same date+type is refused", async () => {
    const store = memoryRunStore();
    const first = await claimRun(store, "2026-12-15", "morning");
    const dup = await claimRun(store, "2026-12-15", "morning");
    expect(first.claimed).toBe(true);
    expect(dup.claimed).toBe(false);
    expect((await claimRun(store, "2026-12-15", "exits")).claimed).toBe(true); // different type is fine
    expect((await claimRun(store, "2026-12-16", "morning")).claimed).toBe(true); // next day is fine
  });
  it("order ids are deterministic per trade and side, so the same order can never be placed twice", () => {
    expect(clientOrderId(7, "buy")).toBe("anch-7-buy");
    expect(clientOrderId(7, "buy")).toBe(clientOrderId(7, "buy"));
    expect(clientOrderId(7, "sell")).toBe("anch-7-sell");
  });
});

describe("ledger maths", () => {
  it("computes P&L and return", () => {
    expect(computePnl(100, 105, 50)).toEqual({ pnlUsd: 250, returnPct: 5 });
    expect(computePnl(100, 90, 10)).toEqual({ pnlUsd: -100, returnPct: -10 });
  });
});
