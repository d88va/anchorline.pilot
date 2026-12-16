// Step 2 check. Usage: npm run alpaca-check            (read-only)
//                    npm run alpaca-check -- --order   (also places and cancels one tiny limit order)
import * as alpaca from "../lib/alpaca";

async function main() {
  const acct = await alpaca.getAccount();
  console.log("Account:", { status: acct.status, equity: acct.equity, cash: acct.cash, buying_power: acct.buying_power, trading_blocked: acct.trading_blocked });

  const clock = await alpaca.getClock();
  console.log("Clock:", clock);

  const today = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  console.log("Next trading days:", (await alpaca.getCalendar(today, end)).slice(0, 5).map((d) => `${d.date} ${d.open}-${d.close}`));

  const pos = await alpaca.getPositions();
  console.log("Open positions:", pos.length);

  if (!process.argv.includes("--order")) return;

  // One tiny order: 1 share of SPY, limit at half the last price, so it can never fill.
  const last = await alpaca.getLastPrice("SPY");
  const limit = Math.round(last * 0.5 * 100) / 100;
  const cid = `anch-test-${Date.now()}-buy`;
  console.log(`SPY last ${last}; placing 1-share limit buy at ${limit} as ${cid}`);
  const { order } = await alpaca.placeOrder({ symbol: "SPY", side: "buy", qty: 1, clientOrderId: cid, type: "limit", limitPrice: limit });
  console.log("Placed:", { id: order?.id, status: order?.status, client_order_id: order?.client_order_id });

  await new Promise((r) => setTimeout(r, 3000));
  await alpaca.cancelOrder(order!.id);
  await new Promise((r) => setTimeout(r, 1500));
  const after = await alpaca.getOrder(order!.id);
  console.log("After cancel:", { id: after.id, status: after.status });
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
