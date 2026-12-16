// Small shared building blocks for the dashboards. Plain inline styles, no framework, mobile friendly.
import type { ReactNode } from "react";
import { START_EQUITY } from "@/lib/dashboard";

export const ist = (d: Date | string | null) =>
  d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }) + " IST" : "never";
export const istDate = (d: string | null) =>
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "-";
export const usd = (n: number, dp = 0) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const signed = (n: number, dp = 0) => (n > 0 ? "+" : n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const pct = (n: number, dp = 1) => (n > 0 ? "+" : "") + n.toFixed(dp) + "%";
export const tone = (n: number) => (n > 0 ? "#0a7a3d" : n < 0 ? "#b3261e" : "#444");

const font = "system-ui, -apple-system, Segoe UI, sans-serif";

export function Page({ title, subtitle, syncedAt, mode, children }: { title: string; subtitle?: string; syncedAt: Date | null; mode: string; children: ReactNode }) {
  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "20px 16px 60px", fontFamily: font, color: "#1b1f24", lineHeight: 1.5 }}>
      <p style={{ margin: 0, fontSize: 13 }}><a href="/" style={{ color: "#555" }}>Anchorline Capital pilot</a></p>
      <h1 style={{ margin: "4px 0 2px", fontSize: 28 }}>{title}</h1>
      {subtitle ? <p style={{ margin: "0 0 6px", color: "#444" }}>{subtitle}</p> : null}
      <p style={{ margin: "0 0 20px", fontSize: 13, color: "#666" }}>
        Synced at {ist(syncedAt)} · Mode: {mode} · Pretend money only (Alpaca paper account)
      </p>
      {children}
      <p style={{ marginTop: 40, fontSize: 12, color: "#777" }}>
        This is a school project using pretend money. Nothing here is investment advice. All times are India time (IST).
      </p>
    </main>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section style={{ margin: "28px 0" }}>
      <h2 style={{ fontSize: 19, margin: "0 0 4px" }}>{title}</h2>
      {note ? <p style={{ margin: "0 0 10px", color: "#555", fontSize: 14 }}>{note}</p> : null}
      {children}
    </section>
  );
}

export function Kpis({ items }: { items: { label: string; value: string; sub?: string; color?: string }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
      {items.map((k) => (
        <div key={k.label} style={{ border: "1px solid #e3e6ea", borderRadius: 10, padding: "12px 14px", background: "#fff" }}>
          <div style={{ fontSize: 12, color: "#666" }}>{k.label}</div>
          <div style={{ fontSize: 24, fontWeight: 650, color: k.color ?? "#1b1f24" }}>{k.value}</div>
          {k.sub ? <div style={{ fontSize: 12, color: "#666" }}>{k.sub}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div style={{ display: "flex", gap: 10, padding: "8px 0", borderBottom: "1px solid #eef0f2" }}>
      <span style={{ fontWeight: 700, color: ok ? "#0a7a3d" : "#b3261e", minWidth: 22 }}>{ok ? "✓" : "✗"}</span>
      <span><b>{label}</b><br /><span style={{ color: "#555", fontSize: 14 }}>{detail}</span></span>
    </div>
  );
}

export function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (!rows.length) return <p style={{ color: "#666", fontStyle: "italic" }}>{empty}</p>;
  const cell = { padding: "7px 10px", borderBottom: "1px solid #eef0f2", verticalAlign: "top" as const, fontSize: 14 };
  return (
    <div style={{ overflowX: "auto", border: "1px solid #e3e6ea", borderRadius: 10, background: "#fff" }}>
      <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 560 }}>
        <thead><tr>{head.map((h) => <th key={h} style={{ ...cell, textAlign: "left", background: "#f6f7f9", fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={cell}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Equity over time vs the $100,000 starting line. Inline SVG, no chart library. */
export function EquityChart({ points, start = START_EQUITY }: { points: { at: Date; equity: number }[]; start?: number }) {
  const W = 640, H = 200, P = 34;
  const all = points.length ? points : [{ at: new Date(), equity: start }];
  const t0 = all[0].at.getTime(), t1 = all[all.length - 1].at.getTime();
  const lo = Math.min(start, ...all.map((p) => p.equity)), hi = Math.max(start, ...all.map((p) => p.equity));
  const pad = Math.max((hi - lo) * 0.2, start * 0.002);
  const y = (v: number) => H - P - ((v - (lo - pad)) / (hi + pad - (lo - pad))) * (H - 2 * P);
  const x = (t: number) => (t1 === t0 ? W / 2 : P + ((t - t0) / (t1 - t0)) * (W - 2 * P));
  const line = all.map((p) => `${x(p.at.getTime()).toFixed(1)},${y(p.equity).toFixed(1)}`).join(" ");
  const lastP = all[all.length - 1];
  return (
    <div style={{ border: "1px solid #e3e6ea", borderRadius: 10, background: "#fff", padding: 8 }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="Portfolio value over time compared with its starting value">
        <line x1={P} x2={W - P} y1={y(start)} y2={y(start)} stroke="#999" strokeDasharray="5 4" />
        <text x={W - P} y={y(start) + 15} fontSize="11" fill="#666" textAnchor="end">Start: {usd(start)}</text>
        {all.length > 1 ? <polyline points={line} fill="none" stroke="#1d4ed8" strokeWidth="2.5" /> : null}
        {all.map((p, i) => <circle key={i} cx={x(p.at.getTime())} cy={y(p.equity)} r={3.5} fill="#1d4ed8" />)}
        <text x={Math.min(x(lastP.at.getTime()) + 6, W - 120)} y={y(lastP.equity) - 8} fontSize="12" fill="#1d4ed8" fontWeight="600">{usd(lastP.equity)}</text>
      </svg>
      <p style={{ margin: "2px 6px 4px", fontSize: 12, color: "#666" }}>
        {points.length <= 1 ? "One point is added after each trading day closes, so the line fills in as the week goes on." : `${points.length} end-of-day points.`}
      </p>
    </div>
  );
}

export function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: "#1d4ed8" }}>{children}</a>;
}
