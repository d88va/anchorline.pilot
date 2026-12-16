import { describe, it, expect } from "vitest";
import { hide } from "@/lib/dashboard";

describe("public pages show no email addresses", () => {
  it("scrubs addresses from free text", () => {
    expect(hide("Contact investor.relations@acme-corp.com or karthik+pilot@school.edu today")).toBe("Contact [email hidden] or [email hidden] today");
  });
  it("leaves ordinary text alone", () => {
    expect(hide("Buy 125 STM (~$4997, conviction 0.42)")).toBe("Buy 125 STM (~$4997, conviction 0.42)");
  });
});
