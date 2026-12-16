import { describe, it, expect } from "vitest";
import { assertPaper, isPaper, PaperGuardError } from "@/lib/paper-guard";

describe("paper guard", () => {
  it("accepts the paper URL (with or without trailing slash)", () => {
    expect(assertPaper("https://paper-api.alpaca.markets")).toBe("https://paper-api.alpaca.markets");
    expect(assertPaper("https://paper-api.alpaca.markets/")).toBe("https://paper-api.alpaca.markets");
  });

  it("REFUSES the live trading URL", () => {
    expect(() => assertPaper("https://api.alpaca.markets")).toThrow(PaperGuardError);
    expect(isPaper("https://api.alpaca.markets")).toBe(false);
  });

  it("refuses missing, empty and look-alike URLs", () => {
    expect(() => assertPaper(undefined)).toThrow(PaperGuardError);
    expect(() => assertPaper("")).toThrow(PaperGuardError);
    expect(() => assertPaper("https://paper-api.alpaca.markets.evil.com")).toThrow(PaperGuardError);
    expect(() => assertPaper("http://paper-api.alpaca.markets")).toThrow(PaperGuardError);
    expect(() => assertPaper("https://evil.com/https://paper-api.alpaca.markets")).toThrow(PaperGuardError);
  });
});
