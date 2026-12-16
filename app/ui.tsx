// Shared building blocks for every page. Styling lives in globals.css; charts are plain HTML/SVG (no chart library).
import type { ReactNode } from "react";
import { START_EQUITY } from "@/lib/dashboard";

export const ist = (d: Date | string | null) =>
  d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }) + " IST" : "never";
export const istDate = (d: string | null) =>
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "-";
export const usd = (n: number, dp = 0) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const signed = (n: number, dp = 0) => (n > 0 ? "+" : n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const pct = (n: number, dp = 1) => (n > 0 ? "+" : "") + n.toFixed(dp) + "%";
export const tone = (n: number) => (n > 0 ? "#0a7a3d" : n < 0 ? "#b3261e" : "#1b1f24");

export const GREEN = "#16a34a", RED = "#dc2626", BLUE = "#1d4ed8", NAVY = "#0f1f3d", GREY = "#cbd2dc";

/* ---------- Page frame ---------- */

export function Page({ title, subtitle, syncedAt, mode, nav, children }: {
  title: string; subtitle?: string; syncedAt?: Date | null; mode?: string; nav?: { id: string; label: string }[]; children: ReactNode;
}) {
  return (
    <>
      <header className="phead">
        <div className="phead-inner">
          <h1>{title}</h1>
          {subtitle ? <p className="sub">{subtitle}</p> : null}
          <div className="metarow">
            {syncedAt !== undefined ? <span className="meta">Synced at {ist(syncedAt)}</span> : null}
            {mode ? <span className="meta">{mode}</span> : null}
            <span className="meta">Pretend money only (Alpaca paper account)</span>
          </div>
        </div>
      </header>
      {nav?.length ? (
        <div className="subnav"><div className="subnav-inner" role="navigation" aria-label="On this page">
          {nav.map((n) => (<a key={n.id} href={`#${n.id}`}>{n.label}</a>))}
        </div></div>
      ) : null}
      <main className="page-wrap">
        {children}
        <p className="pagefoot">A school project using pretend money. Nothing here is investment advice. All times are India time (IST).</p>
      </main>
    </>
  );
}

export function Section({ id, title, note, children }: { id?: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="sec" id={id}>
      <h2>{title}</h2>
      {note ? <p className="note">{note}</p> : null}
      {children}
    </section>
  );
}

export function Kpis({ items }: { items: { label: string; value: string; sub?: string; color?: string }[] }) {
  return (
    <div className="kpis">
      {items.map((k) => (
        <div key={k.label} className="kpi">
          <div className="k">{k.label}</div>
          <div className="v" style={k.color ? { color: k.color } : undefined}>{k.value}</div>
          {k.sub ? <div className="s">{k.sub}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <div className="panel"><h3>{title}</h3>{children}</div>;
}

export function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="check">
      <span className={`tick ${ok ? "ok" : "bad"}`} aria-label={ok ? "passed" : "failed"}>{ok ? "✓" : "✗"}</span>
      <span><b>{label}</b><span className="d">{detail}</span></span>
    </div>
  );
}

export function Badge({ kind, children }: { kind: "open" | "closed" | "pending" | "grey" | "red"; children: ReactNode }) {
  return <span className={`badge b-${kind}`}>{children}</span>;
}

export function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: BLUE, fontWeight: 600 }}>{children}</a>;
}

/* ---------- Charts ---------- */

/** Portfolio value over time with the starting value as a dashed line and a soft area under the curve. */
export function EquityChart({ points, start = START_EQUITY }: { points: { at: Date; equity: number }[]; start?: number }) {
  const W = 640, H = 220, L = 66, R = 18, T = 16, B = 30;
  const all = points.length ? points : [{ at: new Date(), equity: start }];
  const t0 = all[0].at.getTime(), t1 = all[all.length - 1].at.getTime();
  const lo = Math.min(start, ...all.map((p) => p.equity)), hi = Math.max(start, ...all.map((p) => p.equity));
  const pad = Math.max((hi - lo) * 0.25, start * 0.002);
  const yMin = lo - pad, yMax = hi + pad;
  const y = (v: number) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
  const x = (t: number) => (t1 === t0 ? (L + W - R) / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const xy = all.map((p) => [x(p.at.getTime()), y(p.equity)] as const);
  const line = xy.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");
  const area = `${xy[0][0].toFixed(1)},${H - B} ${line} ${xy[xy.length - 1][0].toFixed(1)},${H - B}`;
  const ticks = [yMax, (yMax + yMin) / 2, yMin];
  const dshort = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" });
  const last = all[all.length - 1];
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Portfolio value over time compared with its starting value">
        <defs><linearGradient id="eqfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={BLUE} stopOpacity="0.22" /><stop offset="100%" stopColor={BLUE} stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#eef0f2" />
            <text x={L - 8} y={y(t) + 4} fontSize="11" fill="#7a8494" textAnchor="end">{usd(t)}</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(start)} y2={y(start)} stroke="#9aa3b2" strokeDasharray="5 4" />
        <text x={W - R} y={y(start) - 6} fontSize="11" fill="#5b6573" textAnchor="end">Start {usd(start)}</text>
        {all.length > 1 ? <><polygon points={area} fill="url(#eqfill)" /><polyline points={line} fill="none" stroke={BLUE} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" /></> : null}
        {xy.map(([a, b], i) => <circle key={i} cx={a} cy={b} r={i === xy.length - 1 ? 5 : 3.5} fill={i === xy.length - 1 ? BLUE : "#fff"} stroke={BLUE} strokeWidth="2" />)}
        <text x={Math.min(xy[xy.length - 1][0], W - R - 40)} y={xy[xy.length - 1][1] - 11} fontSize="12" fontWeight="700" fill={NAVY} textAnchor="middle">{usd(last.equity)}</text>
        <text x={L} y={H - 8} fontSize="11" fill="#7a8494">{dshort(all[0].at)}</text>
        {all.length > 1 ? <text x={W - R} y={H - 8} fontSize="11" fill="#7a8494" textAnchor="end">{dshort(last.at)}</text> : null}
      </svg>
      <p className="note" style={{ margin: "6px 2px 0", fontSize: 12.5, color: "#5b6573" }}>
        {points.length <= 1 ? "A point is added each morning and after each close, so the line fills in as the week goes on." : `${points.length} points. Dashed line = starting value.`}
      </p>
    </div>
  );
}

/** Horizontal bars. Values can be positive or negative: green to the right of centre, red to the left. */
export function BarList({ items, format, empty }: { items: { label: string; value: number }[]; format: (n: number) => string; empty: string }) {
  if (!items.length) return <p className="empty">{empty}</p>;
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
  return (
    <div className="bars">
      {items.map((it, i) => {
        const w = (Math.abs(it.value) / max) * 50;
        return (
          <div className="bar-row" key={i}>
            <span className="lab" title={it.label}>{it.label}</span>
            <span className="bar-track"><span className="bar-zero" />
              <span className="bar-fill" style={it.value >= 0 ? { left: "50%", width: `${w}%`, background: GREEN } : { right: "50%", width: `${w}%`, background: RED }} />
            </span>
            <span className="val" style={{ color: tone(it.value) }}>{format(it.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** One bar split into labelled coloured segments, with a legend underneath. */
export function Stack({ segments, format }: { segments: { label: string; value: number; color: string }[]; format?: (n: number) => string }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  if (total <= 0) return <p className="empty">Nothing to show yet.</p>;
  return (
    <div>
      <div className="stack" role="img" aria-label={segments.map((s) => `${s.label} ${format ? format(s.value) : s.value}`).join(", ")}>
        {segments.filter((s) => s.value > 0).map((s, i) => <span key={i} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} title={s.label} />)}
      </div>
      <div className="legend">
        {segments.map((s, i) => (<span key={i}><i className="sw" style={{ background: s.color }} />{s.label} <b>{format ? format(s.value) : s.value}</b></span>))}
      </div>
    </div>
  );
}

/** A single progress bar towards a limit or target, with an optional marker. */
export function Progress({ label, value, max, text, color = BLUE, mark }: { label: string; value: number; max: number; text: string; color?: string; mark?: number }) {
  const w = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div className="bar-row" style={{ gridTemplateColumns: "minmax(90px, 170px) 1fr auto" }}>
      <span className="lab" title={label}>{label}</span>
      <span className="bar-track"><span className="bar-fill" style={{ left: 0, width: `${w}%`, background: color }} />
        {mark !== undefined ? <span className="bar-tick" style={{ left: `${Math.min(100, (mark / max) * 100)}%` }} /> : null}
      </span>
      <span className="val">{text}</span>
    </div>
  );
}

/** Trust per source: bar = trust now, black line = where it started. */
export function TrustBars({ items }: { items: { name: string; prior: number; trust: number }[] }) {
  return (
    <div>
      <div className="bars">
        {items.map((s) => (
          <div className="bar-row" key={s.name} style={{ gridTemplateColumns: "minmax(90px, 150px) 1fr 44px" }}>
            <span className="lab" title={s.name}>{s.name.replace(/ \(.*\)/, "")}</span>
            <span className="bar-track"><span className="bar-fill" style={{ left: 0, width: `${s.trust * 100}%`, background: BLUE }} /><span className="bar-tick" style={{ left: `${s.prior * 100}%` }} /></span>
            <span className="val">{s.trust.toFixed(2)}</span>
          </div>
        ))}
      </div>
      <div className="legend"><span><i className="sw" style={{ background: BLUE }} />Trust now</span><span><i className="sw" style={{ background: NAVY, width: 3 }} />Starting trust</span></div>
    </div>
  );
}

/** Vertical columns, e.g. AI cost per day. Oldest on the left. */
export function Columns({ items, empty }: { items: { label: string; value: number; text: string }[]; empty: string }) {
  if (!items.length) return <p className="empty">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1e-9);
  return (
    <div className="cols">
      {items.map((it, i) => (
        <div className="col" key={i}><b>{it.text}</b><span className="col-bar" style={{ height: `${Math.max(3, (it.value / max) * 100 * 0.72)}%` }} /><small>{it.label}</small></div>
      ))}
    </div>
  );
}
