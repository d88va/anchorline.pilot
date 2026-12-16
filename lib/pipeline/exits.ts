import { dateStr } from "../dates";
// PIPELINE B: the exit run (20:30 UTC, 30 minutes before the close). Sells what the exit manager says to sell.
// Code decides; there is no LLM here. On the final day of the window everything is flattened.
import * as alpaca from "../alpaca";
import { getConfig } from "../env";
import { WINDOW } from "../config";
import { getSql } from "../db";
import { claimRun, dbRunStore } from "../runs";
import { loadRules, logDecision, recordOrder, clientOrderId } from "../ledger";
import { planExits } from "../exits";
import { processInbox } from "../inbox-imap";
import { marketToday, finishRun, errMsg } from "./common";

export async function runExits() {
  const cfg = getConfig();
  const dryRun = cfg.dryRun;
  const sql = getSql();
  const m = await marketToday();
  if (!m.isTradingDay) return { status: "skipped", reason: `${m.date} is not a US trading day` };

  const claim = await claimRun(dbRunStore, m.date, "exits", dryRun);
  if (!claim.claimed) return { status: "skipped", reason: `run ${claim.key} already started (duplicate trigger ignored)` };
  const runId = claim.runId!;
  const errors: string[] = [];
  let placed = 0, rulesVersionId = 0;

  try {
    // Check the inbox first, so "stop trading" or "sell everything" from Karthik is acted on in this very run.
    if (process.env.SKIP_INBOX !== "true") {
      try { await processInbox(); } catch (e) { errors.push(`Inbox check failed: ${errMsg(e)}`); }
    }
    const loaded = await loadRules();
    rulesVersionId = loaded.id;
    const acct = await alpaca.getAccount();
    const positions = await alpaca.getPositions();
    const rows = await sql`select id, symbol, qty, entry_date, planned_exit_date from trades where status in ('planned','open') and dry_run = ${dryRun} order by id`;
    const d = dateStr;

    const actions = planExits({
      trades: rows.map((r) => ({ id: r.id as number, symbol: r.symbol as string, qty: Number(r.qty), entryDate: d(r.entry_date), plannedExitDate: d(r.planned_exit_date) })),
      positions: positions.map((p) => ({ symbol: p.symbol, qty: Number(p.qty), price: Number(p.current_price) })),
      rules: loaded.rules, equity: Number(acct.equity), today: m.date, windowEnd: WINDOW.end, tradingDays: m.tradingDays,
    });

    if (!actions.length) await logDecision(runId, { action: "note", reason: `Exit run ${m.date}: nothing to sell (${rows.length} open trade(s), none at its deadline or over the cap).` });

    for (const a of actions) {
      try {
        const cid = a.kind === "close" ? clientOrderId(a.tradeId, "sell") : clientOrderId(a.tradeId, "sell", `-trim-${m.date.replace(/-/g, "")}`);
        const res = await alpaca.placeOrder({ symbol: a.symbol, side: "sell", qty: a.qty, clientOrderId: cid });
        await recordOrder(a.tradeId, "sell", a.qty, cid, res.order?.id ?? null, res.dryRun ? "dry_run" : res.order!.status, dryRun);
        await logDecision(runId, { symbol: a.symbol, action: a.kind === "close" ? "exit" : "trim", reason: `Sell ${a.qty} ${a.symbol}: ${a.reason}` });
        if (a.kind === "close") await sql`update trades set exit_reason = ${a.reason} where id = ${a.tradeId}`;
        placed++;
      } catch (e) {
        errors.push(`Sell ${a.symbol} failed: ${errMsg(e)}`);
        await logDecision(runId, { symbol: a.symbol, action: "note", reason: `Sell could not be placed: ${errMsg(e)}` });
      }
    }
  } catch (e) { errors.push(`Exit run failed: ${errMsg(e)}`); }

  await finishRun(runId, { status: errors.length ? "completed_with_errors" : "completed", rulesVersionId, ordersPlaced: placed, errors });
  return { status: "ok", date: m.date, dryRun, ordersPlaced: placed, errors };
}
