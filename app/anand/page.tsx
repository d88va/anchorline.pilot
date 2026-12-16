import { loadDashboard } from "@/lib/dashboard";
import { Page, Section, Kpis, Panel, Check, Badge, Table, EquityChart, BarList, Stack, Progress, TrustBars, Link, istDate, usd, signed, pct, tone, GREEN, RED, BLUE } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mr Anand view · Anchorline pilot" };

const NAV = [{ id: "summary", label: "Summary" }, { id: "progress", label: "Results" }, { id: "positions", label: "Positions" }, { id: "risk", label: "Risk" }, { id: "learning", label: "Learning" }];

export default async function AnandPage() {
  const d = await loadDashboard();
  const c = d.compliance;
  const need = Math.max(0, d.target - d.completed);
  const top = [...d.sources].sort((a, b) => b.trust - a.trust)[0];
  const wins = d.closed.filter((t) => (t.pnl ?? 0) > 0).length;
  const losses = d.closed.length - wins;

  const paceText = d.completed >= d.target
    ? `The target of ${d.target} completed trades has been reached.`
    : `${d.completed} of the ${d.target} target trades are complete. ${need} more would be needed with ${d.daysLeft} trading day(s) left in the window. ` +
      (need > d.daysLeft * 4 ? "That is unlikely to be reachable, because every trade must come from specific, checkable news and be sold within three trading days. The system does not lower its standards to chase the number." : "The system is on a realistic pace, still without lowering its standards.");

  return (
    <Page title="Overall summary" subtitle="Mr Anand's view: results, risk and what the system learned." syncedAt={d.syncedAt} mode={d.mode} nav={NAV}>
      <Kpis items={[
        { label: "Portfolio value", value: usd(d.equity), sub: "Started at $100,000" },
        { label: "Profit / loss", value: signed(d.pnl), sub: pct(d.pnlPct, 2), color: tone(d.pnl) },
        { label: "Trades completed", value: `${d.completed} of ${d.target}`, sub: `${d.open.length} open now` },
        { label: "Winning trades", value: d.winRate === null ? "-" : `${d.winRate.toFixed(0)}%`, sub: d.closed.length ? `${wins} of ${d.closed.length}` : "none finished yet" },
      ]} />

      <Section id="summary" title="In plain words">
        <div className="panel">
          <p style={{ fontSize: 16.5, lineHeight: 1.6, margin: 0, maxWidth: "74ch" }}>
            {d.trades.length === 0
              ? "The system is running and reading the news every day, but it has not found news that passes all its rules yet. Staying out of the market is a valid outcome. "
              : d.closed.length === 0
                ? `${d.open.length} position(s) are open and none has been sold yet, so there is no profit or loss to report. `
                : `The portfolio is ${d.pnl >= 0 ? "up" : "down"} ${usd(Math.abs(d.pnl))} (${pct(d.pnlPct, 2)}) since the start. `}
            {paceText}
          </p>
        </div>
      </Section>

      <Section id="progress" title="Results">
        <div className="grid2">
          <Panel title="Portfolio value over time"><EquityChart points={d.snapshots} /></Panel>
          <Panel title="Progress towards the trade target">
            <div className="bars">
              <Progress label="Trades completed" value={d.completed} max={d.target} text={`${d.completed} of ${d.target}`} color={BLUE} />
            </div>
            <p className="note" style={{ margin: "12px 0 14px", fontSize: 13.5 }}>{d.daysLeft} trading day(s) left in the window.</p>
            <Stack segments={[{ label: "Won", value: wins, color: GREEN }, { label: "Lost", value: losses, color: RED }, { label: "Still open", value: d.open.length, color: BLUE }]} />
          </Panel>
          <Panel title="Profit or loss per finished trade">
            <BarList items={d.closed.map((t) => ({ label: t.symbol, value: t.pnl ?? 0 }))} format={(x) => signed(x, 2)} empty="No trade has finished yet. Bars appear here when a position is sold." />
          </Panel>
          <Panel title="Best and worst trade">
            {d.closed.length === 0 ? <p className="empty">No trade has finished yet.</p> : (
              <Table head={["", "Stock", "Result"]} empty="" rows={[["Best", d.best], ...(d.closed.length > 1 ? [["Worst", d.worst]] : [])].map(([label, t]) => {
                const x = t as NonNullable<typeof d.best>;
                return [label as string, <b key="s">{x.symbol}</b>, <span key="r" style={{ color: tone(x.pnl ?? 0), fontWeight: 600 }}>{signed(x.pnl ?? 0, 2)} ({pct(x.returnPct ?? 0, 2)})</span>];
              })} />
            )}
          </Panel>
        </div>
      </Section>

      <Section id="positions" title="Open positions">
        <Table head={["Stock", "Status", "Sell by", "Why it was bought"]} empty="No open positions." rows={d.open.map((t) => [<b key="s">{t.symbol}</b>, t.entryPrice ? <Badge key="b" kind="open">Held</Badge> : <Badge key="b" kind="pending">Waiting for the open</Badge>, istDate(t.plannedExit), <span key="w">{t.reason} <Link href={t.url}>news</Link></span>])} />
      </Section>

      <Section id="risk" title="Is it staying inside the rules?">
        <div className="grid2">
          <Panel title="Limits at a glance">
            <div className="bars">
              <Progress label="Largest position" value={c.maxPositionPct} max={c.maxPct} text={`${c.maxPositionPct.toFixed(1)}% of ${c.maxPct}%`} color={c.maxPositionPct <= c.maxPct ? GREEN : RED} />
              <Progress label="Longest hold" value={c.longestHold} max={c.maxHold} text={`${c.longestHold} of ${c.maxHold} days`} color={c.longestHold <= c.maxHold ? GREEN : RED} />
              <Progress label="Cash held" value={d.cashPct} max={100} mark={c.minCashPct} text={`${d.cashPct.toFixed(0)}% (floor ${c.minCashPct}%)`} color={d.cashPct >= c.minCashPct ? GREEN : RED} />
            </div>
          </Panel>
          <Panel title="Checks">
            <Check ok label="Pretend money only" detail="The system will not start unless it is connected to the paper-trading account." />
            <Check ok={c.maxPositionPct <= c.maxPct} label="No stock above 10% of the portfolio" detail={c.tradeCount ? `Largest so far: ${c.maxPositionPct.toFixed(1)}%.` : "No trades yet."} />
            <Check ok={c.longestHold <= c.maxHold} label={`Everything sold within ${c.maxHold} trading days`} detail={d.closed.length ? `Longest hold so far: ${c.longestHold} day(s).` : "Nothing closed yet."} />
            <Check ok={c.missingProof === 0} label="Every trade has a reason and a news link" detail={`${c.tradeCount - c.missingProof} of ${c.tradeCount} trades.`} />
          </Panel>
        </div>
      </Section>

      <Section id="learning" title="What it has learned" note="The system decides how much to trust each kind of news source, and updates that after every finished trade.">
        <div className="grid2">
          <Panel title="Trust by source"><TrustBars items={d.sources.map((s) => ({ name: s.name as string, prior: s.prior, trust: s.trust }))} /></Panel>
          <Panel title="In short">
            <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.6 }}>{d.closed.length ? `Most trusted source right now: ${top.name}.` : "No trade has finished yet, so nothing has been learned so far; trust is still at its starting values."}</p>
            <p style={{ margin: "12px 0 0", fontSize: 14, color: "#5b6573" }}>AI usage so far: about ${d.totalCost.toFixed(3)} (an estimate from token counts).</p>
          </Panel>
        </div>
        <p style={{ fontSize: 14, marginTop: 16 }}>For every trade, quote and rule change in detail, see <a href="/karthik" style={{ color: BLUE, fontWeight: 600 }}>Karthik&apos;s view</a>.</p>
      </Section>
    </Page>
  );
}
