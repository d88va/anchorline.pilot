// Runs db/*.sql in order, once each. Usage: npm run migrate
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (put it in .env)");
  const sql = neon(url);

  await sql`create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql`select name from _migrations`).map((r) => r.name as string));

  const dir = path.join(process.cwd(), "db");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (done.has(f)) { console.log(`skip   ${f}`); continue; }
    const text = readFileSync(path.join(dir, f), "utf8");
    // Neon's HTTP driver runs one statement per call, so split on semicolons at line ends.
    const stmts = text.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter((s) => s && !/^(--[^\n]*\n?)+$/.test(s));
    for (const s of stmts) await sql.query(s);
    await sql`insert into _migrations (name) values (${f})`;
    console.log(`applied ${f}`);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
