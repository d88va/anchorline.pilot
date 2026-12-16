import { notFound } from "next/navigation";
import { loadDashboard, START_EQUITY } from "@/lib/dashboard";
import { Page, Section, Kpis, Panel, Badge, EquityChart, BarList, Link, istDate, usd, signed, pct, tone } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Family view · Anchorline pilot" };

const NAV = [{ id: "overview", label: "Overview" }, { id: "holding", label: "What we hold" }, { id: "results", label: "Finished trades" }, { id: "safe", label: "Safeguards" }];

export default async function FamilyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1 || n > 14) notFound();

  const d = await loadDashboard();
  const fam = d.families.find((f) => f.id === n) ?? { share: 100 / 14 };
  const k = fam.share / 100; // this family's share of the one pilot portfolio
  const start = START_EQUITY * k;
  const now = d.equity * k;
  const gain = now - start;

  return (
    <Page title={`Representative family ${n} of 14`} subtitle={`Your family's ${fam.share.toFixed(2)}% share of the pilot portfolio, in plain words.`} syncedAt={d.syncedAt} mode={d.mode} nav={NAV}>
      <Kpis items={[
        { label: "Your family started with", value: usd(start) },
        { label: "Worth today", value: usd(now), sub: "at the last sync" },
        { label: "Gain or loss so far", value: signed(gain), sub: pct(d.pnlPct, 2), color: tone(gain) },
        { label: "Trades finished", value: `${d.completed}`, sub: `${d.open.length} still open` },
      ]} />

      <Section id="overview" title="How it works, in one minute">
        <div className="grid2">
          <Panel title="The idea">
            <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.6 }}>
              A computer program reads company news every morning. Only when something specific and checkable happens, it buys one stock for a few days and then sells it.
              It uses pretend money. Fourteen families share the same portfolio equally, so every family sees the same results in proportion.
            </p>
          </Panel>
          <Panel title="Your family's value over time"><EquityChart start={start} points={d.snapshots.map((s) => ({ at: s.at, equity: s.equity * k }))} /></Panel>
        </div>
      </Section>

      <Section id="holding" title="What we hold right now" note="Each holding is kept for at most three trading days, and each one is tied to a single piece of news.">
        {d.open.length === 0 ? (
          <p className="empty">Nothing right now. The program stays out of the market on days with no clear news, and that is a normal, deliberate outcome.</p>
        ) : (
          <div className="hold">
            {d.open.map((t) => (
              <div className="panel" key={t.id}>
                <b className="sym">{t.symbol}</b>{" "}
                {t.entryPrice ? <Badge kind="open">Held</Badge> : <Badge kind="pending">Order placed, waiting for the market to open</Badge>}
                <p>{t.reason}</p>
                <div style={{ fontSize: 13.5, color: "#5b6573" }}>
                  {t.entryPrice && t.qty ? <>About <b style={{ color: "#0f1f3d" }}>{usd(t.entryPrice * t.qty * k)}</b> of your family&apos;s money · </> : null}
                  Sell by <b style={{ color: "#0f1f3d" }}>{istDate(t.plannedExit)}</b> · <Link href={t.url}>Read the news</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section id="results" title="Finished trades" note="Each bar is what that trade earned or lost for your family.">
        <Panel title="Result per trade, for your family">
          <BarList items={d.closed.map((t) => ({ label: t.symbol, value: (t.pnl ?? 0) * k }))} format={(x) => signed(x, 2)} empty="No trade has finished yet. Results appear here as soon as a position is sold." />
        </Panel>
        {d.closed.length ? (
          <div className="hold" style={{ marginTop: 14 }}>
            {d.closed.map((t) => (
              <div className="panel" key={t.id}>
                <b className="sym">{t.symbol}</b> <Badge kind={(t.pnl ?? 0) >= 0 ? "closed" : "red"}>{signed((t.pnl ?? 0) * k, 2)} ({pct(t.returnPct ?? 0, 2)})</Badge>
                <p>{t.reason}</p>
                <div style={{ fontSize: 13.5, color: "#5b6573" }}>Bought {istDate(t.entryDate)} · Sold {istDate(t.exitDate)} · <Link href={t.url}>Read the news</Link></div>
              </div>
            ))}
          </div>
        ) : null}
      </Section>

      <Section id="safe" title="Your safeguards">
        <div className="chips">
          {["Pretend money only. No real money is ever at risk.", "No single stock is ever more than 10% of the portfolio.", "Every position is sold within three trading days.", "Every purchase has a written reason and a link you can open yourself."].map((s) => (
            <span key={s} className="chip"><i aria-hidden="true">✓</i>{s}</span>
          ))}
        </div>
      </Section>
    </Page>
  );
}
