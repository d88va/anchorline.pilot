import { describe, it, expect } from "vitest";
import { dateStr } from "@/lib/dates";

describe("dateStr", () => {
  it("turns a local-midnight Date (how Postgres dates arrive) into YYYY-MM-DD", () => {
    expect(dateStr(new Date(2026, 11, 16))).toBe("2026-12-16"); // 16 Dec 2026, local midnight
    expect(dateStr(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
  it("keeps plain strings, including full timestamps", () => {
    expect(dateStr("2026-12-18")).toBe("2026-12-18");
    expect(dateStr("2026-12-18T00:00:00.000Z")).toBe("2026-12-18");
  });
});
