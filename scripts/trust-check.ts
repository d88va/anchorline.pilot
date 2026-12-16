// Step 7 check: closes FAKE trades with the real ledger + trust code and shows the trust score move.
// Run it only against a throwaway database branch (it writes fake rows).
import { getSql } from "../lib/db";
import { closeTrade, markOpen } from "../lib/ledger";
import { updateTrustForTrade } from "../lib/trust";

const sql = getSql();

async function fakeTrade(sourceName: string, symbol: string, entry: number) {
  const src = (await sql`select id from sources where name = ${sourceName}`)[0];
  const rv = (await sql`select max(id) as id from rules_versions`)[0];
  const n = (await sql`insert into news_items (source_id, url, url_hash, title, symbols) values (${src.id}, ${"https://example.com/fake/" + symbol + Date.now()}, ${"fake" + symbol + Date.now() + Math.random()}, ${"Fake news for " + symbol}, ${[symbol]}) returning id`)[0];
  const t = (await sql`insert into trades (symbol, status, news_item_id, source_id, rules_version_id, reason, evidence_quote, news_url, conviction, qty, planned_exit_date, entry_date, dry_run)
    values (${symbol}, 'planned', ${n.id}, ${src.id}, ${rv.id}, 'FAKE test trade', 'fake quote here', 'https://example.com/fake', 0.5, 100, '2026-12-18', '2026-12-16', true) returning id`)[0];
  await markOpen(t.id, entry);
  return t.id as number;
}

async function show(label: string) {
  const rows = await sql`select name, prior_trust, trust, n_trades, n_wins from sources order by id`;
  console.log(`\n${label}`);
  for (const r of rows) console.log(`  ${String(r.name).padEnd(24)} prior ${Number(r.prior_trust).toFixed(2)}  trust ${Number(r.trust).toFixed(3)}  trades ${r.n_trades}  wins ${r.n_wins}`);
}

async function close(id: number, exit: number, sourceName: string) {
  const c = await closeTrade(id, exit, "2026-12-17", "Hold limit reached (test)");
  const u = await updateTrustForTrade(id);
  console.log(`  trade ${id} [${sourceName}] closed: ${c.returnPct >= 0 ? "+" : ""}${c.returnPct}% (P&L $${c.pnlUsd}) -> trust ${u!.trustBefore.toFixed(3)} to ${u!.trustAfter.toFixed(3)} (${u!.won ? "WIN" : "LOSS"})`);
}

async function main() {
  await show("BEFORE");
  console.log("\nClosing fake trades:");
  await close(await fakeTrade("SEC EDGAR 8-K", "AAA", 100), 104, "SEC EDGAR 8-K");        // win
  await close(await fakeTrade("SEC EDGAR 8-K", "BBB", 50), 47.5, "SEC EDGAR 8-K");         // loss
  await close(await fakeTrade("SEC EDGAR 8-K", "CCC", 20), 19, "SEC EDGAR 8-K");           // loss
  await close(await fakeTrade("Newswire (via Alpaca)", "DDD", 10), 9.4, "Newswire (via Alpaca)"); // loss
  await show("AFTER");

  // Counting the same trade twice must do nothing.
  const last = (await sql`select id from trades order by id desc limit 1`)[0].id;
  const again = await updateTrustForTrade(last);
  console.log(`\nCounting trade ${last} a second time: ${again === null ? "ignored (already counted)" : "COUNTED TWICE (bug)"}`);

  const h = await sql`select s.name, h.trust_before, h.trust_after, h.return_pct, h.won from trust_history h join sources s on s.id = h.source_id order by h.id`;
  console.log("\ntrust_history rows:");
  for (const r of h) console.log(`  ${String(r.name).padEnd(24)} ${Number(r.trust_before).toFixed(3)} -> ${Number(r.trust_after).toFixed(3)}  return ${Number(r.return_pct).toFixed(2)}%  ${r.won ? "win" : "loss"}`);
}
main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
