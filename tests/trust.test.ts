import { describe, it, expect } from "vitest";
import { computeTrust, applyOutcome, TRUST_MIN, TRUST_MAX } from "@/lib/trust";

describe("source trust", () => {
  it("matches the brief's formula (wins+1)/(trades+2) when the prior is neutral 0.5", () => {
    expect(computeTrust(0.5, 0, 0)).toBe(0.5);
    expect(computeTrust(0.5, 1, 1)).toBeCloseTo(2 / 3, 3);
    expect(computeTrust(0.5, 4, 1)).toBeCloseTo(2 / 6, 3);
    expect(computeTrust(0.5, 10, 9)).toBeCloseTo(10 / 12, 3);
  });

  it("starts at the source's own prior (filings 0.7) and one trade cannot swing it far", () => {
    expect(computeTrust(0.7, 0, 0)).toBe(0.7);
    const afterLoss = applyOutcome({ prior: 0.7, trust: 0.7, nTrades: 0, nWins: 0 }, -2.5);
    expect(afterLoss.won).toBe(false);
    expect(afterLoss.trustAfter).toBeCloseTo(0.467, 3); // 1.4/3, down but not collapsed
  });

  it("a LOSING trade lowers trust, a WINNING trade raises it", () => {
    const src = { prior: 0.6, trust: 0.6, nTrades: 0, nWins: 0 };
    const lose = applyOutcome(src, -1);
    const win = applyOutcome(src, +1);
    expect(lose.trustAfter).toBeLessThan(0.6);
    expect(win.trustAfter).toBeGreaterThan(0.6);
  });

  it("a source that keeps leading it wrong counts for less, and less", () => {
    let s = { prior: 0.7, trust: 0.7, nTrades: 0, nWins: 0 };
    const trail: number[] = [];
    for (let i = 0; i < 6; i++) {
      const u = applyOutcome(s, -1.5);
      s = { ...s, trust: u.trustAfter, nTrades: u.nTrades, nWins: u.nWins };
      trail.push(u.trustAfter);
    }
    for (let i = 1; i < trail.length; i++) expect(trail[i]).toBeLessThan(trail[i - 1]);
    expect(trail.at(-1)).toBeLessThan(0.25);
  });

  it("break-even (0%) is not a win", () => {
    expect(applyOutcome({ prior: 0.5, trust: 0.5, nTrades: 0, nWins: 0 }, 0).won).toBe(false);
  });

  it("is clamped to 0.1 .. 1.0", () => {
    expect(computeTrust(0.1, 200, 0)).toBeGreaterThanOrEqual(TRUST_MIN);
    expect(computeTrust(1, 200, 200)).toBeLessThanOrEqual(TRUST_MAX);
    expect(computeTrust(0.05, 0, 0)).toBe(TRUST_MIN);
  });
});
