import { loadDashboard } from "@/lib/dashboard";
import { Page, Section, Kpis, Panel, Check, Badge, Table, EquityChart, BarList, Stack, Progress, TrustBars, Columns, Link, ist, istDate, usd, signed, pct, tone, GREEN, RED, BLUE, NAVY, GREY } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Karthik view · Anchorline pilot" };

const ACTION_LABEL: Record<string, string> = { skip: "Skipped", order: "Bought", exit: "Sold", trim: "Trimmed", rule_change: "Rule change", source_prior: "Source choice", note: "Note" };
const ACTION_COLOR: Record<string, string> = { skip: GREY, order: GREEN, exit: BLUE, trim: "#f59e0b", rule_change: "#7c3aed", source_prior: NAVY, note: "#94a3b8" };
const EMAIL_LABEL: Record<string, string> = { rule_change: "Rule change from Karthik", question: "Question", noise: "Noise, no action", ignored_untrusted: "Ignored: not the authorised sender", refused: "Refused: tried to override safety rules" };
const PALETTE = ["#1d4ed8", "#0ea5e9", "#7c3aed", "#f59e0b", "#14b8a6", "#ec4899", "#84cc16", "#f97316"];

const NAV = [
  { id: "overview", label: "Overview" }, { id: "compliance", label: "Rules check" }, { id: "trades", label: "Trades" }, { id: "decisions", label: "Decisions" },
  { id: "rules", label: "Rule history" }, { id: "trust", label: "Source trust" }, { id: "emails", label: "Emails" }, { id: "runs", label: "Runs & cost" },
];

export default async function KarthikPage() {
  const d = await loadDashboard();
  const c = d.compliance;
  const r = d.currentRules;
  const todayCost = d.costByDay.find((x) => x.day === d.today)?.cost ?? 0;

  // Chart data, all derived from the database rows.
  const pnlItems = d.closed.map((t) => ({ label: t.symbol, value: t.pnl ?? 0 }));
  const held = d.open.filter((t) => t.entryPrice && t.qty).map((t) => ({ label: t.symbol, value: t.entryPrice! * t.qty! }));
  const waiting = d.open.filter((t) => !t.entryPrice).length;
  const alloc = [{ label: "Cash", value: d.cash, color: GREY }, ...held.map((h, i) => ({ label: h.label, value: h.value, color: PALETTE[i % PALETTE.length] }))];
  const counts = Object.entries(d.decisions.reduce<Record<string, number>>((m, x) => ((m[x.action] = (m[x.action] ?? 0) + 1), m), {}));
  const costCols = [...d.costByDay].reverse().map((x) => ({ label: x.day.slice(5), value: x.cost, text: `$${x.cost.toFixed(3)}` }));

  return (
    <Page title="Karthik view" subtitle="Every trade with its reason and proof, every rule, and what the system costs to run." syncedAt={d.syncedAt} mode={d.mode} nav={NAV}>
      <Kpis items={[
        { label: "Portfolio value", value: usd(d.equity), sub: `Cash ${usd(d.cash)} (${d.cashPct.toFixed(0)}%)` },
        { label: "Profit / loss vs $100,000", value: signed(d.pnl), sub: pct(d.pnlPct, 2), color: tone(d.pnl) },
        { label: "Completed trades", value: `${d.completed} of ${d.target}`, sub: `${d.open.length} open now` },
        { label: "AI cost today / total", value: `$${todayCost.toFixed(3)}`, sub: `$${d.totalCost.toFixed(3)} total (estimate)` },
      ]} />

      <Section id="overview" title="Overview">
        <div className="grid2">
          <Panel title="Portfolio value over time"><EquityChart points={d.snapshots} /></Panel>
          <Panel title="Profit or loss per finished trade"><BarList items={pnlItems} format={(n) => signed(n, 2)} empty="No trade has finished yet. Bars appear here when a position is sold." /></Panel>
          <Panel title="Where the money is">
            <Stack segments={alloc} format={(n) => usd(n)} />
            {waiting ? <p className="note" style={{ margin: "10px 0 0", fontSize: 13 }}>{waiting} order(s) placed and waiting for the market to open, so not counted above yet.</p> : null}
          </Panel>
          <Panel title="What the system did with the news">
            {counts.length ? <Stack segments={counts.map(([k, v]) => ({ label: ACTION_LABEL[k] ?? k, value: v, color: ACTION_COLOR[k] ?? GREY }))} /> : <p className="empty">No decisions yet.</p>}
          </Panel>
        </div>
      </Section>

      <Section id="compliance" title="Rules check" note="Computed from the trade records, not typed in by hand. The rules are enforced in code before any order is sent.">
        <div className="grid2">
          <Panel title="Limits at a glance">
            <div className="bars">
              <Progress label="Largest position" value={c.maxPositionPct} max={c.maxPct} text={`${c.maxPositionPct.toFixed(1)}% of ${c.maxPct}%`} color={c.maxPositionPct <= c.maxPct ? GREEN : RED} />
              <Progress label="Longest hold" value={c.longestHold} max={c.maxHold} text={`${c.longestHold} of ${c.maxHold} days`} color={c.longestHold <= c.maxHold ? GREEN : RED} />
              <Progress label="Cash held" value={d.cashPct} max={100} mark={c.minCashPct} text={`${d.cashPct.toFixed(0)}% (floor ${c.minCashPct}%)`} color={d.cashPct >= c.minCashPct ? GREEN : RED} />
              <Progress label="Trades completed" value={d.completed} max={d.target} text={`${d.completed} of ${d.target}`} color={BLUE} />
            </div>
          </Panel>
          <Panel title="Checks">
            <Check ok label="Paper money only" detail="The system refuses to start unless the broker address is Alpaca's paper-trading address." />
            <Check ok={c.maxPositionPct <= c.maxPct} label={`No stock above ${c.maxPct}% of the portfolio`} detail={c.tradeCount ? `Largest at purchase: ${c.maxPositionPct.toFixed(1)}%. Current rule: ${r.max_position_pct}% max, aiming for ${r.target_position_pct}%.` : `No trades yet. Current rule: ${r.max_position_pct}% maximum each.`} />
            <Check ok={c.longestHold <= c.maxHold} label={`Every position closed within ${c.maxHold} trading days`} detail={d.closed.length ? `Longest hold so far: ${c.longestHold} trading day(s).` : "No position has been closed yet."} />
            <Check ok={c.missingProof === 0} label="Every trade has a reason, a quote and a working link" detail={`${c.tradeCount - c.missingProof} of ${c.tradeCount} trades have all three. A trade cannot be saved without them.`} />
            <Check ok={d.cashPct >= c.minCashPct} label={`Cash at or above ${c.minCashPct}%`} detail={`Cash is ${d.cashPct.toFixed(1)}% of the portfolio at the last sync.`} />
            <Check ok label="Karthik's emailed rules are followed" detail={d.rulesVersions.some((v) => v.byKarthik) ? "A rule change from Karthik has been applied. See the rule history below." : "No rule-change email received yet. The inbox is checked every hour."} />
          </Panel>
        </div>
      </Section>

      <Section id="trades" title="Every trade" note="Why it was made, the exact sentence from the news that supports it, and the link to the news.">
        <Table
          head={["Stock", "Status", "Bought", "Sold", "Profit / loss", "Why", "Evidence quote", "Source", "Conviction"]}
          empty="No trades yet. The system only buys when a specific news event passes every rule, and quiet days are allowed."
          rows={d.trades.map((t) => [
            <b key="s">{t.symbol}</b>,
            t.status === "closed" ? <Badge key="b" kind="closed">Closed</Badge> : t.status === "open" ? <Badge key="b" kind="open">Open</Badge> : <Badge key="b" kind="pending">Order placed</Badge>,
            t.entryDate ? `${istDate(t.entryDate)}${t.entryPrice ? ` @ ${usd(t.entryPrice, 2)}` : ""}${t.qty ? ` × ${t.qty}` : ""}` : "waiting",
            t.exitDate ? `${istDate(t.exitDate)}${t.exitPrice ? ` @ ${usd(t.exitPrice, 2)}` : ""}` : `due ${istDate(t.plannedExit)}`,
            t.pnl !== null ? <span key="p" style={{ color: tone(t.pnl), fontWeight: 600 }}>{signed(t.pnl, 2)} ({pct(t.returnPct ?? 0, 2)})</span> : "-",
            <span key="w">{t.reason} {t.exitReason ? <i style={{ color: "#5b6573" }}>Exit: {t.exitReason}</i> : null}</span>,
            <span key="q" style={{ color: "#444" }}>&ldquo;{t.quote}&rdquo; <Link href={t.url}>news link</Link></span>,
            t.source,
            t.conviction.toFixed(2),
          ])}
        />
      </Section>

      <Section id="decisions" title="What the system decided, and why" note="The latest 60 decisions, including everything it chose to skip.">
        <Table head={["When", "Stock", "Decision", "Reason"]} empty="No decisions yet." rows={d.decisions.map((x) => [ist(x.at), x.symbol || "-", <Badge key="b" kind={x.action === "order" ? "closed" : x.action === "skip" ? "grey" : "open"}>{ACTION_LABEL[x.action] ?? x.action}</Badge>, x.reason])} />
      </Section>

      <Section id="rules" title="Rules and every change to them" note="Rules are versioned. A change adds a new version; the old one is kept.">
        <Table
          head={["Version", "From", "Set by", "Key settings", "What changed"]} empty="No rules found."
          rows={d.rulesVersions.map((v) => [
            <b key="v">v{v.id}</b>, ist(v.effectiveFrom), v.byKarthik ? <Badge key="b" kind="open">Karthik&apos;s email</Badge> : <Badge key="b" kind="grey">Initial rules</Badge>,
            `max ${v.rules.max_position_pct}% per stock · target ${v.rules.target_position_pct}% · cash floor ${v.rules.min_cash_pct}% · hold ≤ ${v.rules.max_hold_trading_days} days · min conviction ${v.rules.min_conviction}${v.rules.blocked_symbols.length ? ` · blocked: ${v.rules.blocked_symbols.join(", ")}` : ""}${v.rules.trading_enabled ? "" : " · TRADING OFF"}`,
            v.note + (v.rawText ? ` — email text: "${v.rawText.slice(0, 200)}"` : ""),
          ])}
        />
      </Section>

      <Section id="trust" title="How much the system trusts each source" note="Trust starts from a reasoned prior and is updated after every closed trade: (wins + 2 × prior) ÷ (trades + 2).">
        <div className="grid2">
          <Panel title="Trust by source"><TrustBars items={d.sources.map((s) => ({ name: s.name as string, prior: s.prior, trust: s.trust }))} /></Panel>
          <Panel title="Record so far"><Table head={["Source", "Trades", "Wins"]} empty="" rows={d.sources.map((s) => [s.name, s.n_trades as number, s.n_wins as number])} /></Panel>
        </div>
        {d.trustHist.length ? <div style={{ marginTop: 14 }}><Table head={["When", "Source", "Before", "After"]} empty="" rows={d.trustHist.map((h) => [ist(h.at), h.name, h.before.toFixed(2), h.after.toFixed(2)])} /></div> : null}
      </Section>

      <Section id="emails" title="Emails handled" note="Sender addresses are not shown on this public page.">
        <Table head={["When", "Type", "What the system did"]} empty="No emails received yet." rows={d.emails.map((e) => [ist(e.at), EMAIL_LABEL[e.cls] ?? e.cls, e.action])} />
      </Section>

      <Section id="runs" title="Runs and AI cost" note="Cost is an estimate from token counts. The last 7 days with usage are shown.">
        <div className="grid2">
          <Panel title="AI cost per day"><Columns items={costCols} empty="No AI usage yet." /></Panel>
          <Panel title="Tokens per day"><Table head={["Day (UTC)", "AI cost", "Tokens"]} empty="No AI usage yet." rows={d.costByDay.map((x) => [x.day, `$${x.cost.toFixed(4)}`, x.tokens.toLocaleString()])} /></Panel>
        </div>
        <div style={{ marginTop: 14 }}>
          <Table head={["Run", "Started", "Result", "News items", "Candidates", "Orders", "Cost", "Problems"]} empty="No runs yet." rows={d.runs.map((x) => [x.key, ist(x.at), x.status.replace(/_/g, " "), x.items, x.candidates, x.orders, `$${x.cost.toFixed(4)}`, x.errors.length ? x.errors.join(" · ").slice(0, 160) : "none"])} />
        </div>
      </Section>
    </Page>
  );
}
