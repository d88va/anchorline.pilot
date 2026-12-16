// PIPELINE C: reconcile (21:45 UTC, after the close). Reads fills from Alpaca into the ledger, closes trades,
// computes P&L, updates source trust, and stores a portfolio snapshot for the dashboard.
import * as alpaca from "../alpaca";
import { getConfig } from "../env";
import { getSql } from "../db";
import { claimRun, dbRunStore } from "../runs";
import { closeTrade, markOpen } from "../ledger";
import { updateTrustForTrade } from "../trust";
import { marketToday, finishRun, errMsg } from "./common";

export async function runReconcile() {
  const cfg = getConfig();
  const dryRun = cfg.dryRun;
  const sql = getSql();
  const m = await marketToday();
  if (!m.isTradingDay) return { status: "skipped", reason: `${m.date} is not a US trading day` };
  const claim = await claimRun(dbRunStore, m.date, "reconcile", dryRun);
  if (!claim.claimed) return { status: "skipped", reason: `run ${claim.key} already started (duplicate trigger ignored)` };
  const runId = claim.runId!;
  const errors: string[] = [];
  let closed = 0, opened = 0;

  try {
    if (!dryRun) {
      const orders = await sql`select o.id, o.trade_id, o.side, o.client_order_id, o.alpaca_order_id, o.status, t.status as trade_status, t.qty as trade_qty
        from orders o join trades t on t.id = o.trade_id
        where o.dry_run = false and o.alpaca_order_id is not null and (t.status in ('planned','open') or o.status not in ('filled','canceled','expired','rejected'))
        order by o.id`;
      for (const o of orders) {
        try {
          const a = await alpaca.getOrder(o.alpaca_order_id as string);
          const filledQty = Number(a.filled_qty ?? 0);
          const price = a.filled_avg_price ? Number(a.filled_avg_price) : 0;
          if (a.status !== o.status) await sql`update orders set status = ${a.status} where id = ${o.id}`;

          if (a.status === "filled" && !(await sql`select 1 from fills where order_id = ${o.id}`).length)
            await sql`insert into fills (order_id, qty, price, filled_at) values (${o.id}, ${filledQty}, ${price}, ${a.filled_at ?? new Date().toISOString()})`;

          if (o.side === "buy") {
            if (a.status === "filled") { await sql`update trades set qty = ${filledQty} where id = ${o.trade_id}`; await markOpen(o.trade_id as number, price); opened++; }
            else if (["canceled", "expired", "rejected"].includes(a.status) && filledQty === 0)
              await sql`update trades set status = 'cancelled', exit_reason = ${"Buy order " + a.status} where id = ${o.trade_id} and status = 'planned'`;
          } else if (a.status === "filled") {
            const isTrim = String(o.client_order_id).includes("-trim-");
            if (isTrim) { if (o.status !== "filled") await sql`update trades set qty = qty - ${filledQty} where id = ${o.trade_id}`; }
            else if (o.trade_status !== "closed") {
              const exitDate = (a.filled_at ?? m.clock.timestamp).slice(0, 10);
              const reason = (await sql`select exit_reason from trades where id = ${o.trade_id}`)[0]?.exit_reason ?? "Sold";
              await closeTrade(o.trade_id as number, price, exitDate, reason as string);
              await updateTrustForTrade(o.trade_id as number);
              closed++;
            }
          }
        } catch (e) { errors.push(`Order ${o.client_order_id}: ${errMsg(e)}`); }
      }
    }
    const acct = await alpaca.getAccount();
    await sql`insert into portfolio_snapshots (equity, cash, note) values (${Number(acct.equity)}, ${Number(acct.cash)}, ${`reconcile ${m.date}${dryRun ? " (dry run)" : ""}`})`;
  } catch (e) { errors.push(`Reconcile failed: ${errMsg(e)}`); }

  await finishRun(runId, { status: errors.length ? "completed_with_errors" : "completed", errors });
  return { status: "ok", date: m.date, dryRun, opened, closed, errors };
}
