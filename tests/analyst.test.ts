import { describe, it, expect } from "vitest";
import { verifyQuote, checkResult, recencyFactor } from "@/lib/analyst";

const item = {
  id: 1, symbols: ["ACME"], sourceName: "Newswire (via Alpaca)", publishedAt: "2026-12-15T12:00:00Z",
  title: "ACME Corp. Raises Full-Year Guidance After Strong Third Quarter",
  body: "ACME Corp. said on Monday that it now expects full-year revenue of $5.2 billion, above its prior outlook of $4.8 billion.",
};
const base = { item_id: 1, symbol: "ACME", is_tradeable_event: true, event_type: "guidance", direction: "long" as const, strength: 0.8, horizon_days: 2, reason: "Raised guidance.", risks: "Priced in." };

describe("evidence quote verification", () => {
  it("accepts an exact quote (case and punctuation ignored)", () => {
    expect(verifyQuote("expects full-year revenue of $5.2 billion", item.title + " " + item.body)).toBe(true);
    expect(verifyQuote("ACME CORP. RAISES FULL-YEAR GUIDANCE", item.title)).toBe(true);
  });
  it("REJECTS a fabricated quote", () => {
    expect(verifyQuote("ACME announced record profits and a new CEO", item.title + " " + item.body)).toBe(false);
  });
  it("rejects too short, too long and empty quotes", () => {
    expect(verifyQuote("raises guidance", item.title)).toBe(false);
    expect(verifyQuote("", item.title)).toBe(false);
    expect(verifyQuote(item.body, item.body)).toBe(false); // way over 15 words
  });
  it("a fabricated quote makes the candidate unacceptable even if the LLM says long/0.95", () => {
    const r = checkResult(item, { ...base, strength: 0.95, evidence_quote: "ACME crushed earnings expectations by forty percent" });
    expect(r.evidenceVerified).toBe(false);
    expect(r.accepted).toBe(false);
    expect(r.rejectReason).toContain("NOT found");
  });
  it("a valid quote on a long call is accepted", () => {
    const r = checkResult(item, { ...base, evidence_quote: "now expects full-year revenue of $5.2 billion" });
    expect(r.accepted).toBe(true);
  });
  it("rejects a symbol the item does not list", () => {
    const r = checkResult(item, { ...base, symbol: "ZZZZ", evidence_quote: "now expects full-year revenue of $5.2 billion" });
    expect(r.accepted).toBe(false);
  });
  it("skip answers are never candidates", () => {
    expect(checkResult(item, { ...base, direction: "skip", evidence_quote: "" }).accepted).toBe(false);
  });
});

describe("recency factor", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  it("decays with age", () => {
    expect(recencyFactor("2026-12-16T08:00:00Z", now)).toBe(1);
    expect(recencyFactor("2026-12-15T12:00:00Z", now)).toBeCloseTo(0.5, 1);
    expect(recencyFactor("2026-12-10T12:00:00Z", now)).toBe(0.3);
  });
});
