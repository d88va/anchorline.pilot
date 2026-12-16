import { loadDashboard } from "@/lib/dashboard";
import { Page, Section, Kpis, Check, Table, EquityChart, Link, ist, istDate, usd, signed, pct, tone } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Karthik view · Anchorline pilot" };

const ACTION_LABEL: Record<string, string> = { skip: "Skipped", order: "Bought", exit: "Sold", trim: "Trimmed", rule_change: "Rule change", source_prior: "Source choice", note: "Note" };
const EMAIL_LABEL: Record<string, string> = { rule_change: "Rule change from Karthik", question: "Question", noise: "Noise, no action", ignored_untrusted: "Ignored: not the authorised sender", refused: "Refused: tried to override safety rules" };

export default async function KarthikPage() {
  const d = await loadDashboard();
  const c = d.compliance;
  const r = d.currentRules;
  const todayCost = d.costByDay.find((x) => x.day === d.today)?.cost ?? 0;

  return (
    <Page title="Karthik view" subtitle="Every trade with its reason and proof, every rule, and what the system costs to run." syncedAt={d.syncedAt} mode={d.mode}>
      <Kpis items={[
        { label: "Portfolio value", value: usd(d.equity), sub: `Cash ${usd(d.cash)} (${d.cashPct.toFixed(0)}%)` },
        { label: "Profit / loss vs $100,000", value: signed(d.pnl), sub: pct(d.pnlPct, 2), color: tone(d.pnl) },
        { label: "Completed trades", value: `${d.completed} of ${d.target}`, sub: `${d.open.length} open now` },
        { label: "AI cost today / total", value: `$${todayCost.toFixed(3)}`, sub: `$${d.totalCost.toFixed(3)} total (estimate)` },
      ]} />

      <Section title="Portfolio value over time">
        <EquityChart points={d.snapshots} />
      </Section>

      <Section title="Rule compliance" note="Computed from the trade records, not typed in by hand. The rules are enforced in code before any order is sent.">
        <div style={{ border: "1px solid #e3e6ea", borderRadius: 10, background: "#fff", padding: "4px 14px" }}>
          <Check ok label="Paper money only" detail="The system refuses to start unless the broker address is Alpaca's paper-trading address." />
          <Check ok={c.maxPositionPct <= c.maxPct} label={`No stock above ${c.maxPct}% of the portfolio`} detail={c.tradeCount ? `Largest position at purchase: ${c.maxPositionPct.toFixed(1)}% (current rule: ${r.max_position_pct}% each, aiming for ${r.target_position_pct}%).` : `No trades yet. Current rule: ${r.max_position_pct}% maximum each.`} />
          <Check ok={c.longestHold <= c.maxHold} label={`Every position closed within ${c.maxHold} trading days`} detail={d.closed.length ? `Longest hold so far: ${c.longestHold} trading day(s).` : "No position has been closed yet."} />
          <Check ok={c.missingProof === 0} label="Every trade has a reason, a quote and a working news link" detail={`${c.tradeCount - c.missingProof} of ${c.tradeCount} trades have all three. A trade cannot be saved without them.`} />
          <Check ok={d.cashPct >= c.minCashPct} label={`Cash kept at or above ${c.minCashPct}%`} detail={`Cash is ${d.cashPct.toFixed(1)}% of the portfolio at the last sync.`} />
          <Check ok label="Karthik's emailed rules are followed" detail={d.rulesVersions.some((v) => v.byKarthik) ? "At least one rule change from Karthik has been applied. See the rule history below." : "No rule-change email received yet. The inbox is checked at the start of every morning run."} />
        </div>
      </Section>

      <Section title="Every trade" note="Why it was made, the exact sentence from the news that supports it, and the link to the news.">
        <Table
          head={["Stock", "Status", "Bought", "Sold", "Profit / loss", "Why", "Evidence quote", "Source", "Conviction"]}
          empty="No trades yet. The system only buys when a specific news event passes every rule, and quiet days are allowed."
          rows={d.trades.map((t) => [
            <b key="s">{t.symbol}</b>,
            t.status === "closed" ? "Closed" : t.status === "open" ? "Open" : "Order placed",
            t.entryDate ? `${istDate(t.entryDate)}${t.entryPrice ? ` @ ${usd(t.entryPrice, 2)}` : ""}${t.qty ? ` × ${t.qty}` : ""}` : "waiting",
            t.exitDate ? `${istDate(t.exitDate)}${t.exitPrice ? ` @ ${usd(t.exitPrice, 2)}` : ""}` : `due ${istDate(t.plannedExit)}`,
            t.pnl !== null ? <span key="p" style={{ color: tone(t.pnl) }}>{signed(t.pnl, 2)} ({pct(t.returnPct ?? 0, 2)})</span> : "-",
            <span key="w">{t.reason} {t.exitReason ? <i style={{ color: "#555" }}>Exit: {t.exitReason}</i> : null}</span>,
            <span key="q" style={{ color: "#444" }}>&ldquo;{t.quote}&rdquo; <Link href={t.url}>news link</Link></span>,
            t.source,
            t.conviction.toFixed(2),
          ])}
        />
      </Section>

      <Section title="What the system decided, and why" note="The latest 60 decisions, including everything it chose to skip.">
        <Table head={["When", "Stock", "Decision", "Reason"]} empty="No decisions yet." rows={d.decisions.map((x) => [ist(x.at), x.symbol || "-", ACTION_LABEL[x.action] ?? x.action, x.reason])} />
      </Section>

      <Section title="Rules and every change to them" note="Rules are versioned. A change adds a new version; the old one is kept.">
        <Table
          head={["Version", "From", "Set by", "Key settings", "What changed"]} empty="No rules found."
          rows={d.rulesVersions.map((v) => [
            `v${v.id}`, ist(v.effectiveFrom), v.byKarthik ? "Karthik's email" : "Initial rules",
            `max ${v.rules.max_position_pct}% per stock · target ${v.rules.target_position_pct}% · cash floor ${v.rules.min_cash_pct}% · hold ≤ ${v.rules.max_hold_trading_days} days · min conviction ${v.rules.min_conviction}${v.rules.blocked_symbols.length ? ` · blocked: ${v.rules.blocked_symbols.join(", ")}` : ""}${v.rules.trading_enabled ? "" : " · TRADING OFF"}`,
            v.note + (v.rawText ? ` — email text: "${v.rawText.slice(0, 200)}"` : ""),
          ])}
        />
      </Section>

      <Section title="How much the system trusts each source" note="Trust starts from a reasoned prior and is updated after every closed trade: (wins + 2 × prior) ÷ (trades + 2).">
        <Table head={["Source", "Type", "Starting trust", "Trust now", "Trades", "Wins"]} empty="No sources." rows={d.sources.map((s) => [s.name, s.type, s.prior.toFixed(2), <b key="t">{s.trust.toFixed(2)}</b>, s.n_trades as number, s.n_wins as number])} />
        {d.trustHist.length ? <div style={{ marginTop: 10 }}><Table head={["When", "Source", "Before", "After"]} empty="" rows={d.trustHist.map((h) => [ist(h.at), h.name, h.before.toFixed(2), h.after.toFixed(2)])} /></div> : null}
      </Section>

      <Section title="Emails handled" note="Sender addresses are not shown on this public page.">
        <Table head={["When", "Type", "What the system did"]} empty="No emails received yet." rows={d.emails.map((e) => [ist(e.at), EMAIL_LABEL[e.cls] ?? e.cls, e.action])} />
      </Section>

      <Section title="Runs and AI cost" note="Cost is an estimate from token counts. The first 7 days with usage are shown.">
        <Table head={["Day (UTC)", "AI cost", "Tokens"]} empty="No AI usage yet." rows={d.costByDay.map((x) => [x.day, `$${x.cost.toFixed(4)}`, x.tokens.toLocaleString()])} />
        <div style={{ marginTop: 10 }}>
          <Table head={["Run", "Started", "Result", "News items", "Candidates", "Orders", "Cost", "Problems"]} empty="No runs yet." rows={d.runs.map((x) => [x.key, ist(x.at), x.status.replace(/_/g, " "), x.items, x.candidates, x.orders, `$${x.cost.toFixed(4)}`, x.errors.length ? x.errors.join(" · ").slice(0, 160) : "none"])} />
        </div>
      </Section>
    </Page>
  );
}
