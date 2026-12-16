import { loadDashboard } from "@/lib/dashboard";
import { Page, Section, Kpis, Check, Table, EquityChart, Link, istDate, usd, signed, pct, tone } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mr Anand view · Anchorline pilot" };

export default async function AnandPage() {
  const d = await loadDashboard();
  const c = d.compliance;
  const need = Math.max(0, d.target - d.completed);
  const top = [...d.sources].sort((a, b) => b.trust - a.trust)[0];

  const paceText = d.completed >= d.target
    ? `The target of ${d.target} completed trades has been reached.`
    : `${d.completed} of the ${d.target} target trades are complete. ${need} more would be needed with ${d.daysLeft} trading day(s) left in the window. ` +
      (need > d.daysLeft * 4 ? "That is unlikely to be reachable, because every trade must come from specific, checkable news and be sold within three trading days. The system does not lower its standards to chase the number." : "The system is on a realistic pace, still without lowering its standards.");

  return (
    <Page title="Overall summary" subtitle="Mr Anand's view: results, risk and what the system learned." syncedAt={d.syncedAt} mode={d.mode}>
      <Kpis items={[
        { label: "Portfolio value", value: usd(d.equity), sub: "Started at $100,000" },
        { label: "Profit / loss", value: signed(d.pnl), sub: pct(d.pnlPct, 2), color: tone(d.pnl) },
        { label: "Trades completed", value: `${d.completed} of ${d.target}`, sub: `${d.open.length} open now` },
        { label: "Winning trades", value: d.winRate === null ? "-" : `${d.winRate.toFixed(0)}%`, sub: d.closed.length ? `${d.closed.filter((t) => (t.pnl ?? 0) > 0).length} of ${d.closed.length}` : "none finished yet" },
      ]} />

      <Section title="In plain words">
        <p style={{ fontSize: 16, maxWidth: 720, margin: 0 }}>
          {d.closed.length === 0 && d.open.length === 0 && d.trades.length === 0
            ? "The system is running and reading the news every day, but it has not found news that passes all its rules yet. Staying out of the market is a valid outcome. "
            : `The portfolio is ${d.pnl >= 0 ? "up" : "down"} ${usd(Math.abs(d.pnl))} (${pct(d.pnlPct, 2)}) since the start. `}
          {paceText}
        </p>
      </Section>

      <Section title="Portfolio value over time"><EquityChart points={d.snapshots} /></Section>

      <Section title="Best and worst trade">
        <Table head={["", "Stock", "Result", "Why it was bought"]} empty="No trade has finished yet."
          rows={[["Best", d.best], ...(d.closed.length > 1 ? [["Worst", d.worst]] : [])].filter(([, t]) => t && d.closed.length).map(([label, t]) => {
            const x = t as NonNullable<typeof d.best>;
            return [label as string, <b key="s">{x.symbol}</b>, <span key="r" style={{ color: tone(x.pnl ?? 0) }}>{signed(x.pnl ?? 0, 2)} ({pct(x.returnPct ?? 0, 2)})</span>, <span key="w">{x.reason} <Link href={x.url}>news</Link></span>];
          })} />
      </Section>

      <Section title="Open positions">
        <Table head={["Stock", "Sell by", "Why it was bought"]} empty="No open positions." rows={d.open.map((t) => [<b key="s">{t.symbol}</b>, istDate(t.plannedExit), <span key="w">{t.reason} <Link href={t.url}>news</Link></span>])} />
      </Section>

      <Section title="Is it staying inside the rules?">
        <div style={{ border: "1px solid #e3e6ea", borderRadius: 10, background: "#fff", padding: "4px 14px" }}>
          <Check ok label="Pretend money only" detail="The system will not start unless it is connected to the paper-trading account." />
          <Check ok={c.maxPositionPct <= c.maxPct} label="No stock above 10% of the portfolio" detail={c.tradeCount ? `Largest so far: ${c.maxPositionPct.toFixed(1)}%.` : "No trades yet."} />
          <Check ok={c.longestHold <= c.maxHold} label={`Everything sold within ${c.maxHold} trading days`} detail={d.closed.length ? `Longest hold so far: ${c.longestHold} day(s).` : "Nothing closed yet."} />
          <Check ok={c.missingProof === 0} label="Every trade has a reason and a news link" detail={`${c.tradeCount - c.missingProof} of ${c.tradeCount} trades.`} />
        </div>
      </Section>

      <Section title="What it has learned" note="The system decides how much to trust each kind of news source, and updates that after every finished trade.">
        <Table head={["Source", "Started at", "Trust now", "Trades", "Wins"]} empty="" rows={d.sources.map((s) => [s.name, s.prior.toFixed(2), <b key="t">{s.trust.toFixed(2)}</b>, s.n_trades as number, s.n_wins as number])} />
        <p style={{ fontSize: 14, color: "#555" }}>{d.closed.length ? `Most trusted source right now: ${top.name}.` : "No trade has finished yet, so nothing has been learned so far; trust is still at its starting values."}</p>
      </Section>

      <Section title="Cost of running it"><p style={{ margin: 0 }}>AI usage so far: about ${d.totalCost.toFixed(3)} (an estimate from token counts).</p></Section>

      <p style={{ fontSize: 13 }}>For every trade, quote and rule change in detail, see <a href="/karthik">Karthik&apos;s view</a>.</p>
    </Page>
  );
}
