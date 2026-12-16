// Step 5 check. Renders a normal-day and a quiet-day report with SAMPLE data into ./preview/.
// With  --send <address>  it also emails both (marked as samples) to that one address.
import { mkdirSync, writeFileSync } from "node:fs";
import { buildReport, type ReportData } from "../lib/report";
import { sendMail } from "../lib/mailer";

const base: ReportData = {
  date: "2026-12-16", generatedAt: new Date(), dryRun: false,
  bought: [], sold: [], open: [],
  portfolio: { equity: 100000, cash: 100000, dayPnl: 0 }, completedTrades: 0, targetTrades: 20,
  trustChanges: [], ruleChanges: [], emailsIgnored: [], runCostUsd: 0.02, cumulativeCostUsd: 0.04, itemsReviewed: 133, errors: [],
};

const busy: ReportData = {
  ...base,
  bought: [
    { symbol: "FULT", qty: 120, source: "Newswire (via Alpaca)", reason: "Fulton Financial authorised a new $200 million share buyback and raised its dividend, a direct positive for shareholders.", url: "https://www.marketscreener.com/news/fulton-financial-approves-200-million-buyback-program-raises-dividend-ce7850dfdd8df221" },
    { symbol: "IRDM", qty: 85, source: "Newswire (via Alpaca)", reason: "The FCC approved Rocket Lab's acquisition of Iridium, removing a key regulatory hurdle.", url: "https://www.marketscreener.com/news/rocket-lab-gets-fcc-approval-to-buy-iridium-communications-ce7850dfdd89fe20" },
  ],
  sold: [{ symbol: "XYZ", qty: 40, entryDate: "2026-12-14", exitDate: "2026-12-16", pnlUsd: 132.4, returnPct: 3.31, reason: "Hold limit reached: deadline 2026-12-16 (max 3 trading days).", url: "https://example.com/xyz" }],
  open: [{ symbol: "ABC", qty: 60, entryDate: "2026-12-15", plannedExit: "2026-12-18", daysRemaining: 2, url: "https://example.com/abc" }],
  portfolio: { equity: 100420.5, cash: 71300, dayPnl: 420.5 }, completedTrades: 1,
  trustChanges: [{ source: "Newswire (via Alpaca)", before: 0.6, after: 0.67 }],
  ruleChanges: ["SAMPLE: max position 5% and hold at most 2 days, applied from this run."],
  emailsIgnored: ['SAMPLE: From stranger@example.com ("act now"): ignored, not the authorised sender'],
  paceNote: "Pace: the target of 20 may not be reachable; quality is not lowered to chase it.",
};

const quiet: ReportData = { ...base, quietReason: "No event passed the threshold today: 133 items reviewed, 0 concrete positive events with a verified quote." };

async function main() {
  mkdirSync("preview", { recursive: true });
  const reports = [["busy-day", buildReport(busy)], ["quiet-day", buildReport(quiet)]] as const;
  for (const [name, r] of reports) {
    writeFileSync(`preview/${name}.html`, r.html);
    writeFileSync(`preview/${name}.txt`, `Subject: ${r.subject}\n\n${r.text}`);
    console.log(`Rendered ${name}: "${r.subject}"`);
  }
  const i = process.argv.indexOf("--send");
  if (i > -1) {
    const to = process.argv[i + 1];
    if (!to || !to.includes("@")) throw new Error("--send needs an address");
    for (const [name, r] of reports) {
      const id = await sendMail({ to, subject: `[SAMPLE ${name}] ${r.subject}`, text: "SAMPLE DATA, not real trades.\n\n" + r.text, html: `<p style="color:#b3261e"><b>SAMPLE DATA, not real trades.</b></p>` + r.html, kind: "report_test" });
      console.log(`Sent ${name} (message id ${id})`);
    }
  }
}
main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
