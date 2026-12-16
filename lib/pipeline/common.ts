import * as alpaca from "../alpaca";
import { addCalendarDays } from "../calendar";
import { getSql } from "../db";

/** Today's US trading date, the trading calendar around it, and whether today is a trading day. */
export async function marketToday() {
  const clock = await alpaca.getClock();
  const date = clock.timestamp.slice(0, 10); // New York date (the clock string carries the NY offset)
  const cal = await alpaca.getCalendar(addCalendarDays(date, -10), addCalendarDays(date, 21));
  const tradingDays = cal.map((c) => c.date);
  return { clock, date, tradingDays, isTradingDay: tradingDays.includes(date), prevTradingDay: [...tradingDays].filter((d) => d < date).pop() ?? addCalendarDays(date, -1) };
}

export async function finishRun(runId: number, f: { status: string; rulesVersionId?: number; itemsSeen?: number; candidates?: number; ordersPlaced?: number; errors: string[] }) {
  const sql = getSql();
  const c = (await sql`select coalesce(sum(tokens_in),0)::int as tin, coalesce(sum(tokens_out),0)::int as tout, coalesce(sum(cost_usd),0)::float as cost from llm_calls where run_id = ${runId}`)[0];
  await sql`update runs set status = ${f.status}, finished_at = now(), rules_version_id = coalesce(${f.rulesVersionId ?? null}, rules_version_id),
            items_seen = ${f.itemsSeen ?? 0}, candidates = ${f.candidates ?? 0}, orders_placed = ${f.ordersPlaced ?? 0},
            tokens_in = ${c.tin}, tokens_out = ${c.tout}, cost_usd = ${c.cost}, errors = ${JSON.stringify(f.errors)}::jsonb where id = ${runId}`;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);
