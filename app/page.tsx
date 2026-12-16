import { loadDashboard } from "@/lib/dashboard";
import { ist, usd, signed, pct } from "./ui";

export const dynamic = "force-dynamic";

const VIEWS = [
  { href: "/karthik", who: "For Karthik", title: "Every trade, rule and cost", text: "Each trade with the news quote and link behind it, the rules and every change to them, how much each source is trusted, emails handled, and what the AI costs." },
  { href: "/family/1", who: "For families", title: "Representative family 1 of 14", text: "Your family's share in plain words: what we hold, why we bought it, and how it is doing." },
  { href: "/anand", who: "For Mr Anand", title: "Overall summary", text: "Results, risk checks and what the system has learned, on a single page." },
];

const STEPS = [
  ["Read", "Every morning it reads company news and official SEC filings from the last 24 hours."],
  ["Decide", "The AI reads and explains. Strict code decides: how much to buy, how much cash to keep, and when to sell."],
  ["Prove", "Every trade has a written reason, the exact sentence from the news, and a link you can open yourself."],
];

const SAFEGUARDS = ["Pretend money only", "No stock above 10% of the portfolio", "Everything sold within 3 trading days", "Every trade has a source link"];

export default async function Home() {
  // The headline numbers are optional: if the database is unreachable the page still loads.
  let live: Awaited<ReturnType<typeof loadDashboard>> | null = null;
  try { live = await loadDashboard(); } catch { live = null; }

  return (
    <>
      <header className="hero">
        <div className="home-wrap hero-inner">
          <span className="eyebrow"><span className="dot" /> Running now · pretend money only</span>
          <h1>News in. <em>Reasoned</em> trades out.</h1>
          <p className="lead">
            Anchorline Capital is an automated pilot that reads company news, buys a stock only when a specific event passes strict rules,
            and sells within three trading days. It uses a $100,000 paper-trading account, so no real money is at risk.
          </p>

          {live ? (
            <>
              <div className="live" aria-label="Live results">
                <div><div className="k">Portfolio value</div><div className="v">{usd(live.equity)}</div><div className="s">started at $100,000</div></div>
                <div><div className="k">Profit / loss</div><div className="v" style={{ color: live.pnl > 0 ? "#0a7a3d" : live.pnl < 0 ? "#b3261e" : undefined }}>{signed(live.pnl)}</div><div className="s">{pct(live.pnlPct, 2)}</div></div>
                <div><div className="k">Trades completed</div><div className="v">{live.completed} <span style={{ fontSize: 15, fontWeight: 500, color: "#5b6573" }}>of {live.target}</span></div><div className="s">{live.open.length} open now</div></div>
              </div>
              <p className="synced">Synced at {ist(live.syncedAt)}</p>
            </>
          ) : null}
        </div>
      </header>

      <main className="home-wrap">
        <section className="section" aria-labelledby="views">
          <h2 id="views">Choose your view</h2>
          <div className="cards">
            {VIEWS.map((v) => (
              <a key={v.href} href={v.href} className="card">
                <span className="for">{v.who}</span>
                <h3>{v.title}</h3>
                <p>{v.text}</p>
                <span className="go">Open <span aria-hidden="true">→</span></span>
              </a>
            ))}
          </div>
        </section>

        <section className="section" aria-labelledby="how">
          <h2 id="how">How it works</h2>
          <div className="steps">
            {STEPS.map(([t, d]) => (<div key={t} className="step"><b>{t}</b><span>{d}</span></div>))}
          </div>
        </section>

        <section className="section" aria-labelledby="safe">
          <h2 id="safe">Built-in safeguards</h2>
          <div className="chips">
            {SAFEGUARDS.map((s) => (<span key={s} className="chip"><i aria-hidden="true">✓</i>{s}</span>))}
          </div>
        </section>

        <footer className="footer">
          <span>A school project for the Mesa School of Business. Nothing here is investment advice. Times are India time (IST).</span>
          <span><a href="/health">System health</a> · <a href="https://github.com/d88va/anchorline.pilot" target="_blank" rel="noopener noreferrer">Code</a></span>
        </footer>
      </main>
    </>
  );
}
