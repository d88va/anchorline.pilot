import { dateStr } from "./dates";
// Everything the three public dashboards show comes from this one function, straight from the database.
// Only LIVE (non dry-run) rows are shown. Sender email addresses are never exposed on these public pages.
import { getSql } from "./db";
import { WINDOW, TARGET_TRADES } from "./config";
import { DEFAULT_RULES, type Rules } from "./rules";

export const START_EQUITY = 100_000;

export type Trade = {
  id: number; symbol: string; status: string; source: string; reason: string; quote: string; url: string;
  conviction: number; qty: number | null; entryDate: string | null; exitDate: string | null; plannedExit: string;
  entryPrice: number | null; exitPrice: number | null; pnl: number | null; returnPct: number | null; exitReason: string | null;
};

const day = (x: unknown) => (x ? dateStr(x) : null);
const numOrNull = (x: unknown) => (x === null || x === undefined ? null : Number(x));
/** The pages are public and must show no email addresses, so any free text is scrubbed before display (the database is untouched). */
export const hide = (s: string) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email hidden]");

/** Trading days (Mon-Fri) from a to b, counting b but not a. Good enough for the hold-limit check. */
export function weekdaysBetween(a: string, b: string): number {
  let n = 0;
  const d = new Date(`${a}T00:00:00Z`);
  const end = new Date(`${b}T00:00:00Z`);
  while (d < end) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}

export async function loadDashboard() {
  const sql = getSql();
  const [snaps, tradeRows, ruleRows, sources, trustHist, decisions, emails, runs, costByDay, families] = await Promise.all([
    sql`select taken_at, equity::float as equity, cash::float as cash from portfolio_snapshots order by taken_at`,
    sql`select t.id, t.symbol, t.status, s.name as source, t.reason, t.evidence_quote, t.news_url, t.conviction::float as conviction, t.qty,
               t.entry_date, t.exit_date, t.planned_exit_date, t.entry_price, t.exit_price, t.pnl_usd, t.return_pct, t.exit_reason
        from trades t join sources s on s.id = t.source_id where t.dry_run = false and t.status <> 'cancelled' order by t.id desc`,
    sql`select id, effective_from, source_email_id, raw_text, rules, note from rules_versions order by id desc`,
    sql`select name, type, prior_trust::float as prior, trust::float as trust, n_trades, n_wins from sources order by id`,
    sql`select h.created_at, s.name, h.trust_before::float as before, h.trust_after::float as after, h.trade_id
        from trust_history h join sources s on s.id = h.source_id order by h.id desc limit 40`,
    sql`select d.created_at, d.symbol, d.action, d.reason from decision_log d left join runs r on r.id = d.run_id
        where coalesce(r.dry_run, false) = false order by d.id desc limit 60`,
    sql`select created_at, class, action_taken from emails where direction = 'in' order by id desc limit 20`,
    sql`select run_key, type, status, started_at, items_seen, candidates, orders_placed, tokens_in, tokens_out, cost_usd::float as cost, errors
        from runs where dry_run = false order by id desc limit 30`,
    sql`select to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD') as day, sum(l.cost_usd)::float as cost, sum(l.tokens_in + l.tokens_out)::int as tokens
        from llm_calls l left join runs r on r.id = l.run_id where coalesce(r.dry_run, false) = false group by 1 order by 1 desc limit 7`,
    sql`select id, name, share_pct::float as share from families order by id`,
  ]);

  const trades: Trade[] = tradeRows.map((t) => ({
    id: t.id as number, symbol: t.symbol as string, status: t.status as string, source: t.source as string, reason: hide(t.reason as string),
    quote: hide(t.evidence_quote as string), url: t.news_url as string, conviction: Number(t.conviction), qty: numOrNull(t.qty),
    entryDate: day(t.entry_date), exitDate: day(t.exit_date), plannedExit: day(t.planned_exit_date)!,
    entryPrice: numOrNull(t.entry_price), exitPrice: numOrNull(t.exit_price), pnl: numOrNull(t.pnl_usd), returnPct: numOrNull(t.return_pct), exitReason: t.exit_reason ? hide(t.exit_reason as string) : null,
  }));

  const rulesVersions = ruleRows.map((r) => ({
    id: r.id as number, effectiveFrom: new Date(r.effective_from as string), byKarthik: !!r.source_email_id,
    rules: { ...DEFAULT_RULES, ...(r.rules as Partial<Rules>) } as Rules, note: hide((r.note as string) ?? ""), rawText: hide((r.raw_text as string) ?? ""),
  }));
  const currentRules = rulesVersions[0]?.rules ?? DEFAULT_RULES;

  const snapshots = snaps.map((s) => ({ at: new Date(s.taken_at as string), equity: Number(s.equity), cash: Number(s.cash) }));
  const last = snapshots[snapshots.length - 1];
  const equity = last?.equity ?? START_EQUITY;
  const cash = last?.cash ?? START_EQUITY;

  const closed = trades.filter((t) => t.status === "closed");
  const open = trades.filter((t) => t.status === "open" || t.status === "planned");
  const wins = closed.filter((t) => (t.pnl ?? 0) > 0);
  const best = [...closed].sort((a, b) => (b.pnl ?? 0) - (a.pnl ?? 0))[0];
  const worst = [...closed].sort((a, b) => (a.pnl ?? 0) - (b.pnl ?? 0))[0];

  // Compliance checks, computed from the data (not typed in by hand).
  const withPrice = trades.filter((t) => t.entryPrice && t.qty);
  const maxPositionPct = withPrice.length ? Math.max(...withPrice.map((t) => ((t.entryPrice! * t.qty!) / Math.max(equity, START_EQUITY)) * 100)) : 0;
  const holds = closed.filter((t) => t.entryDate && t.exitDate).map((t) => weekdaysBetween(t.entryDate!, t.exitDate!));
  const longestHold = holds.length ? Math.max(...holds) : 0;
  const missingProof = trades.filter((t) => !t.url || !t.quote || !t.reason).length;
  const cashPct = equity > 0 ? (cash / equity) * 100 : 100;

  const lastSync = [last?.at, ...runs.map((r) => new Date(r.started_at as string))].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0] ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const daysLeft = today > WINDOW.end ? 0 : weekdaysBetween(today, WINDOW.end) + (today >= WINDOW.start && new Date().getUTCDay() % 6 !== 0 ? 1 : 0);

  return {
    mode: process.env.DRY_RUN === "true" ? "dry run (no orders sent)" : "live paper trading",
    syncedAt: lastSync, today, daysLeft,
    equity, cash, cashPct, pnl: equity - START_EQUITY, pnlPct: ((equity - START_EQUITY) / START_EQUITY) * 100, snapshots,
    trades, open, closed, completed: closed.length, target: TARGET_TRADES, winRate: closed.length ? (wins.length / closed.length) * 100 : null, best, worst,
    rulesVersions, currentRules, sources, trustHist: trustHist.map((h) => ({ at: new Date(h.created_at as string), name: h.name as string, before: Number(h.before), after: Number(h.after) })),
    decisions: decisions.map((d) => ({ at: new Date(d.created_at as string), symbol: (d.symbol as string) ?? "", action: d.action as string, reason: hide(d.reason as string) })),
    emails: emails.map((e) => ({ at: new Date(e.created_at as string), cls: (e.class as string) ?? "", action: hide((e.action_taken as string) ?? "") })),
    runs: runs.map((r) => ({ key: r.run_key as string, type: r.type as string, status: r.status as string, at: new Date(r.started_at as string), items: r.items_seen as number,
      candidates: r.candidates as number, orders: r.orders_placed as number, tokens: (r.tokens_in as number) + (r.tokens_out as number), cost: Number(r.cost), errors: ((r.errors as string[]) ?? []).map(hide) })),
    costByDay: costByDay.map((c) => ({ day: c.day as string, cost: Number(c.cost), tokens: Number(c.tokens) })),
    totalCost: costByDay.reduce((s, c) => s + Number(c.cost), 0),
    families: families.map((f) => ({ id: f.id as number, name: f.name as string, share: Number(f.share) })),
    compliance: { maxPositionPct, longestHold, missingProof, tradeCount: trades.length, maxHold: currentRules.max_hold_trading_days, minCashPct: currentRules.min_cash_pct, maxPct: 10 },
  };
}
export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
