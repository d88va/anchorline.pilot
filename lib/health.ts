import { isPaper } from "./paper-guard";
import { missingEnv } from "./env";
import { getSql } from "./db";

// Public health report. Only booleans and variable NAMES; never values, keys or emails.
export async function getHealth() {
  const paper = isPaper(process.env.ALPACA_BASE_URL);
  const missing = missingEnv();
  let db: "ok" | "error" | "not_configured" = "not_configured";
  let rulesVersion: number | null = null;

  if (process.env.DATABASE_URL) {
    try {
      const sql = getSql();
      const rows = await sql`select max(id) as v from rules_versions`;
      rulesVersion = rows[0]?.v ?? null;
      db = "ok";
    } catch {
      db = "error";
    }
  }

  return {
    ok: paper && missing.length === 0 && db === "ok",
    paper_only: paper,
    database: db,
    missing_env: missing,
    active_rules_version: rulesVersion,
    mode: process.env.DRY_RUN === "true" ? "dry_run" : "live_paper",
    checked_at: new Date().toISOString(),
  };
}
