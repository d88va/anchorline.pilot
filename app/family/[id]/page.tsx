import { notFound } from "next/navigation";
import { loadDashboard, START_EQUITY } from "@/lib/dashboard";
import { Page, Section, Kpis, Table, EquityChart, Link, ist, istDate, usd, signed, pct, tone } from "../../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Family view · Anchorline pilot" };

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
  const pnlOf = (x: number | null) => (x ?? 0) * k;

  return (
    <Page title={`Representative family ${n} of 14`} subtitle={`Your family's ${fam.share.toFixed(2)}% share of the pilot portfolio, in plain words.`} syncedAt={d.syncedAt} mode={d.mode}>
      <p style={{ fontSize: 15, maxWidth: 680 }}>
        A computer program reads company news every morning and, only when something specific and checkable happens, buys one stock for a few days and then sells it.
        It uses pretend money. Fourteen families share the same portfolio equally, so every family sees the same results in proportion.
      </p>

      <Kpis items={[
        { label: "Your family started with", value: usd(start) },
        { label: "Worth today", value: usd(now), sub: `at ${ist(d.syncedAt)}` },
        { label: "Gain or loss so far", value: signed(gain), sub: pct(d.pnlPct, 2), color: tone(gain) },
        { label: "Trades finished", value: `${d.completed}`, sub: `${d.open.length} still open` },
      ]} />

      <Section title="Value over time">
        <EquityChart start={start} points={d.snapshots.map((s) => ({ at: s.at, equity: s.equity * k }))} />
      </Section>

      <Section title="What we hold right now" note="Each holding is kept for at most three trading days, and each one is tied to a single piece of news.">
        <Table
          head={["Stock", "Roughly invested for your family", "Why we bought it", "To be sold by"]}
          empty="Nothing right now. The program stays out of the market on days with no clear news, and that is a normal, deliberate outcome."
          rows={d.open.map((t) => [
            <b key="s">{t.symbol}</b>,
            t.entryPrice && t.qty ? usd(t.entryPrice * t.qty * k) : "order placed, waiting for the market to open",
            <span key="w">{t.reason} <Link href={t.url}>Read the news</Link></span>,
            istDate(t.plannedExit),
          ])}
        />
      </Section>

      <Section title="Finished trades">
        <Table
          head={["Stock", "Bought", "Sold", "Result for your family", "Why we bought it"]}
          empty="No trade has finished yet."
          rows={d.closed.map((t) => [
            <b key="s">{t.symbol}</b>, istDate(t.entryDate), istDate(t.exitDate),
            <span key="r" style={{ color: tone(t.pnl ?? 0) }}>{signed(pnlOf(t.pnl), 2)} ({pct(t.returnPct ?? 0, 2)})</span>,
            <span key="w">{t.reason} <Link href={t.url}>Read the news</Link></span>,
          ])}
        />
      </Section>

      <Section title="Your safeguards">
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: 15 }}>
          <li>Pretend money only, in a paper-trading account. No real money is ever at risk.</li>
          <li>No single stock is ever more than 10% of the portfolio.</li>
          <li>Every position is sold within three trading days.</li>
          <li>Every purchase has a written reason and a link you can open yourself.</li>
        </ul>
      </Section>
    </Page>
  );
}
