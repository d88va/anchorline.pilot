// Idempotency: a run is identified by run_key (date + type). The first caller claims it; a duplicate cron fire gets null.
import { getSql } from "./db";

export interface RunStore {
  /** Returns a run id if this caller claimed the key, or null if it was already claimed. */
  claim(runKey: string, type: string, dryRun: boolean): Promise<number | null>;
}

export const runKey = (date: string, type: string) => `${date}:${type}`;

export async function claimRun(store: RunStore, date: string, type: string, dryRun = false) {
  const key = runKey(date, type);
  const id = await store.claim(key, type, dryRun);
  return { key, runId: id, claimed: id !== null };
}

/** Real store: the UNIQUE constraint on runs.run_key makes the claim atomic. */
export const dbRunStore: RunStore = {
  async claim(key, type, dryRun) {
    const sql = getSql();
    const rows = await sql`
      insert into runs (run_key, type, dry_run) values (${key}, ${type}, ${dryRun})
      on conflict (run_key) do nothing returning id`;
    return rows.length ? (rows[0].id as number) : null;
  },
};

/** In-memory store for tests. */
export function memoryRunStore(): RunStore {
  const seen = new Set<string>();
  let n = 0;
  return { async claim(key) { if (seen.has(key)) return null; seen.add(key); return ++n; } };
}
