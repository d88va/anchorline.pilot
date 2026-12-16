// EVENING REPORT: built from DB numbers (never from the LLM). Times are shown in IST; stored in UTC.
export type ReportData = {
  date: string; // US trading date, YYYY-MM-DD
  generatedAt: Date;
  dryRun: boolean;
  bought: { symbol: string; qty: number; reason: string; url: string; source: string }[];
  sold: { symbol: string; qty: number; reason: string; pnlUsd: number; returnPct: number; entryDate: string; exitDate: string; url: string }[];
  open: { symbol: string; qty: number; entryDate: string; plannedExit: string; daysRemaining: number; url: string }[];
  portfolio: { equity: number; cash: number; dayPnl: number };
  completedTrades: number;
  targetTrades: number;
  trustChanges: { source: string; before: number; after: number }[];
  ruleChanges: string[];     // changes received and applied (with what could not be applied)
  emailsIgnored: string[];   // e.g. "From outsider@x.com: ignored, not the authorised sender"
  runCostUsd: number;
  cumulativeCostUsd: number;
  itemsReviewed: number;
  quietReason?: string;      // why nothing was bought, when bought is empty
  paceNote?: string;         // honest note if behind the 20-trade pace
  errors: string[];          // source / LLM / Alpaca failures, stated plainly
};

export const istString = (d: Date) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(d) + " IST";

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (n: number) => `${n >= 0 ? "+" : "-"}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildReport(d: ReportData): { subject: string; text: string; html: string } {
  const subject = `Anchorline pilot: ${d.date}, ${d.bought.length} bought, ${d.sold.length} sold${d.dryRun ? " [DRY RUN]" : ""}`;
  const sections: { title: string; lines: { text: string; url?: string }[] }[] = [];

  const quiet = d.bought.length === 0 && d.sold.length === 0;
  if (quiet) {
    sections.push({
      title: "No trades today",
      lines: [{ text: d.quietReason ?? `No event passed the threshold; ${d.itemsReviewed} items reviewed.` }],
    });
  }
  if (d.bought.length) {
    sections.push({
      title: "Bought (orders queued for today's open)",
      lines: d.bought.map((b) => ({ text: `${b.symbol} x${b.qty} (${b.source}): ${b.reason}`, url: b.url })),
    });
  } else if (!quiet) {
    sections.push({ title: "Bought", lines: [{ text: d.quietReason ?? "Nothing bought today." }] });
  }
  if (d.sold.length) {
    sections.push({
      title: "Sold",
      lines: d.sold.map((s) => ({
        text: `${s.symbol} x${s.qty}, ${s.entryDate} to ${s.exitDate}: ${signed(s.pnlUsd)} (${s.returnPct >= 0 ? "+" : ""}${s.returnPct.toFixed(2)}%). Why sold: ${s.reason}`,
        url: s.url,
      })),
    });
  }
  sections.push({
    title: "Open trades",
    lines: d.open.length
      ? d.open.map((o) => ({ text: `${o.symbol} x${o.qty}, bought ${o.entryDate}, sell by ${o.plannedExit} (${o.daysRemaining} trading day${o.daysRemaining === 1 ? "" : "s"} left)`, url: o.url }))
      : [{ text: "None." }],
  });
  sections.push({
    title: "Next 3 days: what will be sold when",
    lines: d.open.length
      ? [...d.open].sort((a, b) => a.plannedExit.localeCompare(b.plannedExit)).map((o) => ({ text: `${o.plannedExit}: ${o.symbol}` }))
      : [{ text: "Nothing scheduled." }],
  });
  sections.push({
    title: "Portfolio",
    lines: [
      { text: `Value ${money(d.portfolio.equity)} | Cash ${money(d.portfolio.cash)} | Day P&L ${signed(d.portfolio.dayPnl)}` },
      { text: `Completed trades so far: ${d.completedTrades} of ${d.targetTrades}${d.paceNote ? ". " + d.paceNote : ""}` },
    ],
  });
  sections.push({
    title: "Source trust changes",
    lines: d.trustChanges.length ? d.trustChanges.map((t) => ({ text: `${t.source}: ${t.before.toFixed(2)} to ${t.after.toFixed(2)}` })) : [{ text: "No changes since yesterday." }],
  });
  if (d.ruleChanges.length) sections.push({ title: "Rule changes received", lines: d.ruleChanges.map((t) => ({ text: t })) });
  if (d.emailsIgnored.length) sections.push({ title: "Emails not acted on", lines: d.emailsIgnored.map((t) => ({ text: t })) });
  sections.push({ title: "Run cost", lines: [{ text: `Today ${money(d.runCostUsd)} (estimate) | Total so far ${money(d.cumulativeCostUsd)} | ${d.itemsReviewed} news items reviewed` }] });
  if (d.errors.length) sections.push({ title: "Problems during the run", lines: d.errors.map((t) => ({ text: t })) });

  const text =
    `Anchorline Capital pilot report, ${d.date}${d.dryRun ? " (DRY RUN: no real orders placed)" : ""}\nGenerated ${istString(d.generatedAt)}\n\n` +
    sections.map((s) => `${s.title.toUpperCase()}\n` + s.lines.map((l) => `- ${l.text}${l.url ? `\n  ${l.url}` : ""}`).join("\n")).join("\n\n") +
    "\n\nPaper trading only. Pretend money.\n";

  const html =
    `<div style="font-family:system-ui,Arial,sans-serif;max-width:640px;margin:0 auto;color:#1a1a1a;line-height:1.45">` +
    `<h2 style="margin:0 0 4px">Anchorline pilot: ${esc(d.date)}</h2>` +
    `<div style="color:#666;font-size:13px;margin-bottom:16px">Generated ${esc(istString(d.generatedAt))}${d.dryRun ? " &middot; <b>DRY RUN: no real orders placed</b>" : ""}</div>` +
    sections.map((s) => `<h3 style="margin:18px 0 6px;font-size:15px;border-bottom:1px solid #ddd;padding-bottom:3px">${esc(s.title)}</h3><ul style="margin:0;padding-left:20px">` +
      s.lines.map((l) => `<li style="margin:4px 0">${esc(l.text)}${l.url ? ` <a href="${esc(l.url)}">source</a>` : ""}</li>`).join("") + `</ul>`).join("") +
    `<p style="color:#888;font-size:12px;margin-top:22px">Paper trading only. Pretend money.</p></div>`;

  return { subject, text, html };
}
