import { dateStr } from "./dates";
// Gathers every number in the evening report from the DATABASE (never from the LLM).
import { getSql } from "./db";
import type { ReportData } from "./report";
import { tradingDaysBetween } from "./calendar";

export async function gatherReportData(args: { date: string; soldSince: string; tradingDays: string[]; runId: number | null; dryRun: boolean; itemsReviewed: number;
  equity: number; cash: number; lastEquity: number; targetTrades?: number; errors?: string[]; quietReason?: string }): Promise<ReportData> {
  const sql = getSql();
  const { date } = args;

  const bought = await sql`
    select t.symbol, t.qty, t.reason, t.news_url, s.name as source from trades t join sources s on s.id = t.source_id
    where t.entry_date = ${date} and t.status in ('planned','open','closed') and t.dry_run = ${args.dryRun} order by t.id`;
  const sold = await sql`
    select symbol, qty, exit_reason, pnl_usd, return_pct, entry_date, exit_date, news_url from trades
    where exit_date >= ${args.soldSince} and exit_date < ${date} and status = 'closed' and dry_run = ${args.dryRun} order by id`;
  const open = await sql`
    select symbol, qty, entry_date, planned_exit_date, news_url from trades
    where status in ('planned','open') and dry_run = ${args.dryRun} order by planned_exit_date, id`;
  const completed = await sql`select count(*)::int as n from trades where status = 'closed' and dry_run = ${args.dryRun}`;
  const trust = await sql`
    select s.name, h.trust_before, h.trust_after from trust_history h join sources s on s.id = h.source_id
    where h.created_at > now() - interval '1 day' order by h.id`;
  const rules = await sql`select note from rules_versions where source_email_id is not null and created_at > now() - interval '1 day' order by id`;
  const ignored = await sql`
    select from_addr, subject, class from emails where direction = 'in' and class in ('ignored_untrusted','refused') and created_at > now() - interval '1 day'`;
  const cost = await sql`select coalesce(sum(cost_usd) filter (where created_at > now() - interval '1 day'), 0)::float as today, coalesce(sum(cost_usd), 0)::float as total from llm_calls`;

  const d = dateStr;
  const completedN = (completed[0].n as number) ?? 0;
  const target = args.targetTrades ?? 20;
  return {
    date, generatedAt: new Date(), dryRun: args.dryRun,
    bought: bought.map((b) => ({ symbol: b.symbol, qty: Number(b.qty), reason: b.reason, url: b.news_url, source: b.source })),
    sold: sold.map((s) => ({ symbol: s.symbol, qty: Number(s.qty), reason: s.exit_reason ?? "", pnlUsd: Number(s.pnl_usd), returnPct: Number(s.return_pct), entryDate: d(s.entry_date), exitDate: d(s.exit_date), url: s.news_url })),
    open: open.map((o) => ({ symbol: o.symbol, qty: Number(o.qty), entryDate: d(o.entry_date), plannedExit: d(o.planned_exit_date), daysRemaining: tradingDaysBetween(date, d(o.planned_exit_date), args.tradingDays), url: o.news_url })),
    portfolio: { equity: args.equity, cash: args.cash, dayPnl: args.equity - args.lastEquity },
    completedTrades: completedN, targetTrades: target,
    trustChanges: trust.map((t) => ({ source: t.name, before: Number(t.trust_before), after: Number(t.trust_after) })),
    ruleChanges: rules.map((r) => r.note as string),
    emailsIgnored: ignored.map((e) => `From ${e.from_addr} ("${e.subject}"): ${e.class === "refused" ? "refused, it tried to override safety rules" : "ignored, not the authorised sender"}`),
    runCostUsd: Number(cost[0].today), cumulativeCostUsd: Number(cost[0].total),
    itemsReviewed: args.itemsReviewed, quietReason: args.quietReason, errors: args.errors ?? [],
    paceNote: completedN < target ? `Pace: the target of ${target} may not be reachable; quality is not lowered to chase it.` : undefined,
  };
}
