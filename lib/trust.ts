// SOURCE TRUST: the "sources that keep leading it wrong count for less" behaviour.
//
// After a trade closes, the outcome is credited to the source that triggered it:
//   n_trades += 1;  n_wins += 1 if the net return is above 0.
//   trust = (n_wins + k*prior) / (n_trades + k), with k = 2, clamped to 0.1 .. 1.0
//
// With a neutral prior of 0.5 this is exactly the brief's  (n_wins + 1) / (n_trades + 2)  (Laplace smoothing).
// Using each source's own prior (filings 0.7, wires 0.6, news 0.5) means a source starts where we decided it should,
// and one trade cannot swing it far: that is the smoothing. Trust feeds the Cut's conviction on the next run.
import { getSql } from "./db";

export const TRUST_MIN = 0.1;
export const TRUST_MAX = 1.0;
const PRIOR_WEIGHT = 2; // the prior counts as 2 imaginary trades

export function computeTrust(prior: number, nTrades: number, nWins: number): number {
  const t = (nWins + PRIOR_WEIGHT * prior) / (nTrades + PRIOR_WEIGHT);
  return Math.round(Math.min(TRUST_MAX, Math.max(TRUST_MIN, t)) * 1000) / 1000;
}

export type TrustUpdate = { nTrades: number; nWins: number; trustBefore: number; trustAfter: number; won: boolean };

/** Pure: what happens to a source's numbers when one more trade closes with `returnPct`. */
export function applyOutcome(src: { prior: number; trust: number; nTrades: number; nWins: number }, returnPct: number): TrustUpdate {
  const won = returnPct > 0;
  const nTrades = src.nTrades + 1;
  const nWins = src.nWins + (won ? 1 : 0);
  return { nTrades, nWins, trustBefore: src.trust, trustAfter: computeTrust(src.prior, nTrades, nWins), won };
}

/**
 * Updates the source behind a CLOSED trade. Safe to call twice: a trade can only ever move trust once
 * (unique index on trust_history.trade_id). Returns null if it was already counted.
 */
export async function updateTrustForTrade(tradeId: number): Promise<(TrustUpdate & { source: string; returnPct: number }) | null> {
  const sql = getSql();
  const t = (await sql`select source_id, return_pct, status from trades where id = ${tradeId}`)[0];
  if (!t) throw new Error(`Trade ${tradeId} not found`);
  if (t.status !== "closed" || t.return_pct == null) throw new Error(`Trade ${tradeId} is not closed yet`);
  if ((await sql`select 1 from trust_history where trade_id = ${tradeId}`).length) return null;

  const s = (await sql`select id, name, prior_trust, trust, n_trades, n_wins from sources where id = ${t.source_id}`)[0];
  const ret = Number(t.return_pct);
  const u = applyOutcome({ prior: Number(s.prior_trust), trust: Number(s.trust), nTrades: s.n_trades, nWins: s.n_wins }, ret);

  // history row first: its unique index makes a concurrent duplicate fail before sources is touched
  await sql`insert into trust_history (source_id, trade_id, trust_before, trust_after, return_pct, won)
            values (${s.id}, ${tradeId}, ${u.trustBefore}, ${u.trustAfter}, ${ret}, ${u.won})`;
  await sql`update sources set n_trades = ${u.nTrades}, n_wins = ${u.nWins}, trust = ${u.trustAfter} where id = ${s.id}`;
  return { ...u, source: s.name as string, returnPct: ret };
}

/** Reconcile helper: counts every closed trade not yet credited. */
export async function updateTrustForAllClosed(): Promise<number> {
  const sql = getSql();
  const rows = await sql`select t.id from trades t where t.status = 'closed' and t.return_pct is not null
                         and not exists (select 1 from trust_history h where h.trade_id = t.id) order by t.exit_date, t.id`;
  let n = 0;
  for (const r of rows) if (await updateTrustForTrade(r.id as number)) n++;
  return n;
}
