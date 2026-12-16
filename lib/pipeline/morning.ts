// PIPELINE A: the morning run (13:00 UTC, before the US open).
// inbox -> ingest -> analyse -> verify -> THE CUT -> orders -> ledger -> report email (ALWAYS, even on failure).
import * as alpaca from "../alpaca";
import { getConfig } from "../env";
import { WINDOW, TARGET_TRADES, DAILY_PACE } from "../config";
import { getSql } from "../db";
import { claimRun, dbRunStore } from "../runs";
import { loadRules, logDecision, createTrade, recordOrder, clientOrderId } from "../ledger";
import { MIN_CONVICTION_FLOOR, type Rules } from "../rules";
import { ingestAll } from "../ingest";
import { saveItems, saveAnalysis } from "../newsstore";
import { analyzeItems, recencyFactor, type AnalyzableItem } from "../analyst";
import { linkOpens } from "../links";
import { runCut, type Candidate } from "../cut";
import { processInbox } from "../inbox-imap";
import { gatherReportData } from "../report-data";
import { buildReport } from "../report";
import { sendMail } from "../mailer";
import { marketToday, finishRun, errMsg } from "./common";

const MAX_ITEMS_TO_ANALYSE = 60;
// News pages that are listings/themes rather than the article itself are not acceptable citations.
const NOT_AN_ARTICLE = /\/(theme|themes|tag|tags|topic|topics|category|categories|quote|quotes|stocks|symbol)\/?(\?|$|[a-z0-9-]+\/?$)/i;

/** If we are behind the 4-trades-a-day pace from day 3 on, the conviction bar may drop a little, never below the floor. */
export function paceAdjust(rules: Rules, dayNumber: number, completed: number): { rules: Rules; note?: string } {
  const expected = Math.max(0, (dayNumber - 1) * DAILY_PACE);
  if (dayNumber < 3 || completed >= expected) return { rules };
  const lowered = Math.max(MIN_CONVICTION_FLOOR, Math.round((rules.min_conviction - 0.05) * 100) / 100);
  if (lowered >= rules.min_conviction) return { rules };
  return { rules: { ...rules, min_conviction: lowered },
    note: `Behind pace (${completed} completed vs about ${expected} expected by day ${dayNumber}): minimum conviction lowered from ${rules.min_conviction} to ${lowered} (floor ${MIN_CONVICTION_FLOOR}). Quote and link checks still apply.` };
}

export async function runMorning() {
  const cfg = getConfig(); // throws unless the Alpaca URL is the paper URL
  const dryRun = cfg.dryRun;
  const sql = getSql();
  const m = await marketToday();
  if (!m.isTradingDay) return { status: "skipped", reason: `${m.date} is not a US trading day` };

  const claim = await claimRun(dbRunStore, m.date, "morning", dryRun);
  if (!claim.claimed) return { status: "skipped", reason: `run ${claim.key} already started (duplicate trigger ignored)` };
  const runId = claim.runId!;

  const errors: string[] = [];
  let itemsReviewed = 0, accepted = 0, ordersPlaced = 0, rulesVersionId = 0;
  let quietReason: string | undefined;
  const notes: string[] = [];
  let equity = 0, cash = 0, lastEquity = 0;

  try {
    // 1. Inbox first, so a rule change from Karthik lands before any trading.
    if (process.env.SKIP_INBOX !== "true") { // SKIP_INBOX is only for local rehearsals
      try { const r = await processInbox(); if (r.checked) notes.push(`Inbox: ${r.checked} message(s) processed.`); }
      catch (e) { errors.push(`Inbox check failed: ${errMsg(e)}`); }
    }

    const loaded = await loadRules();
    rulesVersionId = loaded.id;
    await sql`update runs set rules_version_id = ${rulesVersionId} where id = ${runId}`;

    // Log, once, how the system chose and weighted its sources.
    if (!(await sql`select 1 from decision_log where action = 'source_prior' limit 1`).length) {
      const src = await sql`select name, type, prior_trust from sources order by id`;
      await logDecision(runId, { action: "source_prior", reason: "Chosen sources and starting trust: " + src.map((s) => `${s.name} (${s.type}) ${Number(s.prior_trust).toFixed(2)}`).join("; ") +
        ". Reason: filings and company press releases are primary sources, so they start highest (0.7); newswires are secondhand (0.6); general news is lowest (0.5). Trust is then updated after every closed trade." });
    }

    // 2. Pace-aware rules (never below the conviction floor).
    const dayNumber = m.tradingDays.filter((d) => d >= WINDOW.start && d <= m.date).length;
    const doneRow = (await sql`select count(*)::int as n from trades where status = 'closed' and dry_run = ${dryRun}`)[0];
    const pace = paceAdjust(loaded.rules, dayNumber, doneRow.n as number);
    const rules = pace.rules;
    if (pace.note) { notes.push(pace.note); await logDecision(runId, { action: "note", reason: pace.note }); }

    // 3. Ingest + save.
    const since = new Date(Date.now() - 24 * 36e5).toISOString();
    const ing = await ingestAll(since);
    errors.push(...ing.errors.map((e) => `Source failed: ${e}`));
    const saved = await saveItems(ing.items);
    itemsReviewed = saved.length;

    // 4. Which items still need analysis (not analysed before), single-company, tradable.
    const ids = saved.map((s) => s.id);
    const done = new Set((ids.length ? await sql`select news_item_id from analyses where news_item_id = any(${ids})` : []).map((r) => r.news_item_id as number));
    const fresh = saved.filter((s) => !done.has(s.id) && s.item.symbols.length <= 3)
      .sort((a, b) => b.item.publishedAt.localeCompare(a.item.publishedAt)).slice(0, MAX_ITEMS_TO_ANALYSE * 2);
    const tradableCache = new Map<string, boolean>();
    const symbols = [...new Set(fresh.map((s) => s.item.symbols[0]))];
    for (let i = 0; i < symbols.length; i += 10)
      await Promise.all(symbols.slice(i, i + 10).map(async (sym) => tradableCache.set(sym, await alpaca.isTradable(sym))));
    const toAnalyse = fresh.filter((s) => tradableCache.get(s.item.symbols[0])).slice(0, MAX_ITEMS_TO_ANALYSE);

    const analyzable: AnalyzableItem[] = toAnalyse.map((s) => ({ id: s.id, title: s.item.title, body: s.item.body, symbols: s.item.symbols, sourceName: s.item.sourceName, publishedAt: s.item.publishedAt }));
    const an = await analyzeItems(analyzable, { extraNotes: rules.extra_notes, runId });
    errors.push(...an.errors.map((e) => `Analyst: ${e}`));

    // 5. Save analyses; turn accepted ones into candidates after the link and price checks.
    const candidates: Candidate[] = [];
    const trustRows = await sql`select id, trust from sources`;
    const trustOf = new Map(trustRows.map((r) => [r.id as number, Number(r.trust)]));
    for (const r of an.results) {
      const s = toAnalyse.find((x) => x.id === r.itemId)!;
      const analysisId = await saveAnalysis(r, runId);
      if (!r.accepted) { await logDecision(runId, { symbol: r.symbol, newsItemId: r.itemId, action: "skip", reason: r.rejectReason ?? r.reason }); continue; }
      if (NOT_AN_ARTICLE.test(new URL(s.item.url).pathname)) { await logDecision(runId, { symbol: r.symbol, newsItemId: r.itemId, action: "skip", reason: `Link is a listing page, not the article: ${s.item.url}` }); continue; }
      if (!(await linkOpens(s.item.url))) { await logDecision(runId, { symbol: r.symbol, newsItemId: r.itemId, action: "skip", reason: `News link did not return HTTP 200: ${s.item.url}` }); continue; }
      let price: number;
      try { price = await alpaca.getLastPrice(r.symbol); } catch { await logDecision(runId, { symbol: r.symbol, newsItemId: r.itemId, action: "skip", reason: "Could not get a price." }); continue; }
      accepted++;
      candidates.push({ symbol: r.symbol, newsItemId: r.itemId, analysisId, sourceId: s.sourceId, sourceName: s.item.sourceName, strength: r.strength,
        sourceTrust: trustOf.get(s.sourceId) ?? 0.5, recencyFactor: recencyFactor(s.item.publishedAt), price, reason: r.reason, evidenceQuote: r.evidenceQuote, newsUrl: s.item.url });
    }

    // 6. THE CUT, with fresh account numbers.
    const acct = await alpaca.getAccount();
    equity = Number(acct.equity); cash = Number(acct.cash); lastEquity = Number(acct.last_equity);
    const positions = await alpaca.getPositions();
    const holdings: Record<string, number> = {};
    for (const p of positions) holdings[p.symbol] = Number(p.market_value);
    const openRow = (await sql`select count(*)::int as n from trades where status in ('planned','open') and dry_run = ${dryRun}`)[0];
    const cut = runCut(candidates, rules, { equity, cash, holdings, openCount: Math.max(positions.length, openRow.n as number) },
      { today: m.date, tradingDays: m.tradingDays, windowEnd: WINDOW.end });
    for (const d of cut.decisions) await logDecision(runId, { symbol: d.symbol, newsItemId: d.newsItemId, action: d.action, reason: d.reason });

    // 7. Ledger row first, then the Alpaca order (client_order_id ties them together).
    for (const o of cut.orders) {
      let tradeId: number | null = null;
      try {
        tradeId = await createTrade(o, rulesVersionId, m.date, dryRun);
        const cid = clientOrderId(tradeId, "buy");
        const res = await alpaca.placeOrder({ symbol: o.candidate.symbol, side: "buy", qty: o.qty, clientOrderId: cid });
        await recordOrder(tradeId, "buy", o.qty, cid, res.order?.id ?? null, res.dryRun ? "dry_run" : res.order!.status, dryRun);
        ordersPlaced++;
      } catch (e) {
        errors.push(`Order for ${o.candidate.symbol} failed: ${errMsg(e)}`);
        if (tradeId) await sql`update trades set status = 'cancelled', exit_reason = ${"Order failed: " + errMsg(e)} where id = ${tradeId}`;
        await logDecision(runId, { symbol: o.candidate.symbol, newsItemId: o.candidate.newsItemId, action: "skip", reason: `Order could not be placed: ${errMsg(e)}` });
      }
    }

    if (ordersPlaced === 0) {
      const skips = (await sql`select reason from decision_log where run_id = ${runId} and action = 'skip' limit 200`).length;
      quietReason = `No trades today: ${itemsReviewed} news items reviewed, ${an.results.length} analysed, ${accepted} passed the quote and link checks, ` +
        `none passed the Cut (${skips} skips logged with reasons on the dashboard).` + (rules.trading_enabled && !rules.liquidate_all ? "" : " Trading is switched off in the current rules.");
    }
  } catch (e) {
    errors.push(`Run failed part-way: ${errMsg(e)}`);
  }

  // 8. The report ALWAYS goes out. Retry twice; if it still fails, the failure is recorded on the run.
  let reportSent = false;
  try {
    if (!equity) { try { const a = await alpaca.getAccount(); equity = Number(a.equity); cash = Number(a.cash); lastEquity = Number(a.last_equity); } catch { errors.push("Alpaca account unavailable for the report"); } }
    const data = await gatherReportData({ date: m.date, soldSince: m.prevTradingDay, tradingDays: m.tradingDays, runId, dryRun, itemsReviewed,
      equity, cash, lastEquity, targetTrades: TARGET_TRADES, errors: [...notes, ...errors], quietReason });
    const rep = buildReport(data);
    for (let i = 0; i < 3 && !reportSent; i++) {
      try { await sendMail({ to: cfg.reportTo, subject: rep.subject, text: rep.text, html: rep.html, kind: "report" }); reportSent = true; }
      catch (e) { if (i === 2) errors.push(`Report email failed: ${errMsg(e)}`); else await new Promise((r) => setTimeout(r, 1500)); }
    }
  } catch (e) { errors.push(`Report could not be built: ${errMsg(e)}`); }

  // A start-of-day point for the dashboard chart (live runs only).
  if (!dryRun && equity > 0) { try { await sql`insert into portfolio_snapshots (equity, cash, note) values (${equity}, ${cash}, ${"morning " + m.date})`; } catch { /* chart point is optional */ } }

  await finishRun(runId, { status: errors.length ? "completed_with_errors" : "completed", rulesVersionId, itemsSeen: itemsReviewed, candidates: accepted, ordersPlaced, errors });
  return { status: "ok", date: m.date, dryRun, rulesVersionId, itemsReviewed, accepted, ordersPlaced, reportSent, errors };
}
