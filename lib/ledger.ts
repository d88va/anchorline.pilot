// LEDGER: every trade, order, fill and decision is written here with its reason and news link.
import { getSql } from "./db";
import { normalizeRules, type Rules } from "./rules";
import type { CutOrder } from "./cut";

/** Pure: P&L for a closed trade. */
export function computePnl(entryPrice: number, exitPrice: number, qty: number) {
  const pnl = (exitPrice - entryPrice) * qty;
  const returnPct = entryPrice > 0 ? ((exitPrice - entryPrice) / entryPrice) * 100 : 0;
  return { pnlUsd: Math.round(pnl * 100) / 100, returnPct: Math.round(returnPct * 100) / 100 };
}

/** The newest rules version. Every run calls this and records the id in its run row. */
export async function loadRules(): Promise<{ id: number; rules: Rules }> {
  const sql = getSql();
  const rows = await sql`select id, rules from rules_versions order by id desc limit 1`;
  if (!rows.length) throw new Error("No rules_versions row: run the migrations");
  return { id: rows[0].id as number, rules: normalizeRules(rows[0].rules as Partial<Rules>) };
}

export async function logDecision(runId: number | null, d: { symbol?: string; newsItemId?: number; action: string; reason: string }) {
  const sql = getSql();
  await sql`insert into decision_log (run_id, symbol, news_item_id, action, reason)
            values (${runId}, ${d.symbol ?? null}, ${d.newsItemId ?? null}, ${d.action}, ${d.reason})`;
}

/**
 * Creates the trade row for a Cut order. The table itself requires news_item_id, reason, quote and URL (NOT NULL),
 * so a trade without a specific news event cannot exist.
 */
export async function createTrade(o: CutOrder, rulesVersionId: number, entryDate: string, dryRun: boolean): Promise<number> {
  const c = o.candidate;
  const sql = getSql();
  const rows = await sql`
    insert into trades (symbol, status, news_item_id, analysis_id, source_id, rules_version_id, reason, evidence_quote,
                        news_url, conviction, qty, planned_exit_date, entry_date, dry_run)
    values (${c.symbol}, 'planned', ${c.newsItemId}, ${c.analysisId}, ${c.sourceId}, ${rulesVersionId}, ${c.reason}, ${c.evidenceQuote},
            ${c.newsUrl}, ${o.conviction}, ${o.qty}, ${o.plannedExit}, ${entryDate}, ${dryRun})
    returning id`;
  return rows[0].id as number;
}

/** client_order_id = anch-<trade_id>-<buy|sell> so every Alpaca order maps back to a ledger row. Unique in the DB. */
export const clientOrderId = (tradeId: number, side: "buy" | "sell", suffix = "") => `anch-${tradeId}-${side}${suffix}`;

export async function recordOrder(tradeId: number, side: "buy" | "sell", qty: number, clientId: string, alpacaId: string | null, status: string, dryRun: boolean) {
  const sql = getSql();
  await sql`insert into orders (trade_id, side, client_order_id, alpaca_order_id, status, qty, dry_run)
            values (${tradeId}, ${side}, ${clientId}, ${alpacaId}, ${status}, ${qty}, ${dryRun})
            on conflict (client_order_id) do nothing`;
}

export async function markOpen(tradeId: number, entryPrice: number) {
  const sql = getSql();
  await sql`update trades set status = 'open', entry_price = ${entryPrice} where id = ${tradeId}`;
}

export async function closeTrade(tradeId: number, exitPrice: number, exitDate: string, exitReason: string) {
  const sql = getSql();
  const t = (await sql`select entry_price, qty from trades where id = ${tradeId}`)[0];
  if (!t || t.entry_price == null) throw new Error(`Trade ${tradeId} has no entry price`);
  const { pnlUsd, returnPct } = computePnl(Number(t.entry_price), exitPrice, Number(t.qty));
  await sql`update trades set status = 'closed', exit_price = ${exitPrice}, exit_date = ${exitDate},
            exit_reason = ${exitReason}, pnl_usd = ${pnlUsd}, return_pct = ${returnPct} where id = ${tradeId}`;
  return { pnlUsd, returnPct };
}
