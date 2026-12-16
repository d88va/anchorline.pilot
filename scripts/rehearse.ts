// LOCAL REHEARSAL: runs morning -> exits -> reconcile in DRY_RUN against whatever database DATABASE_URL points at
// (use a throwaway Neon branch). Alpaca is only READ; no order is ever sent. The report goes to the pilot's own inbox.
process.env.DRY_RUN = "true";
process.env.SKIP_INBOX = "true";
process.env.REPORT_TO = process.env.GMAIL_USER ?? process.env.REPORT_TO;

async function main() {
  const { runMorning } = await import("../lib/pipeline/morning");
  const { runExits } = await import("../lib/pipeline/exits");
  const { runReconcile } = await import("../lib/pipeline/reconcile");
  const which = process.argv[2] ?? "all";
  if (which === "all" || which === "morning") console.log("MORNING:", JSON.stringify(await runMorning(), null, 1));
  if (which === "all" || which === "exits") console.log("EXITS:", JSON.stringify(await runExits(), null, 1));
  if (which === "all" || which === "reconcile") console.log("RECONCILE:", JSON.stringify(await runReconcile(), null, 1));
}
main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
