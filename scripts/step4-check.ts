// Step 4 check (no database needed): real news -> analyst decisions -> fabricated-quote test.
import { ingestAll } from "../lib/ingest";
import { isTradable } from "../lib/alpaca";
import { analyzeItems, verifyQuote, checkResult, type AnalyzableItem } from "../lib/analyst";

async function main() {
  const since = new Date(Date.now() - 24 * 36e5).toISOString();
  const { items, errors } = await ingestAll(since);
  console.log(`Ingested ${items.length} items from the last 24h. Source errors: ${errors.length ? errors.join(" | ") : "none"}`);
  const bySource = items.reduce<Record<string, number>>((m, i) => ((m[i.sourceName] = (m[i.sourceName] ?? 0) + 1), m), {});
  console.log("By source:", bySource);

  // Single-company items only (market roundups list many symbols), on tradable US symbols.
  const cache = new Map<string, boolean>();
  const picked: AnalyzableItem[] = [];
  const usedSymbols = new Set<string>();
  for (const it of items) {
    if (picked.length >= 10) break;
    if (it.symbols.length > 3) continue;
    const sym = it.symbols[0];
    if (usedSymbols.has(sym)) continue;
    if (!cache.has(sym)) cache.set(sym, await isTradable(sym));
    if (!cache.get(sym)) continue;
    usedSymbols.add(sym);
    picked.push({ id: picked.length + 1, title: it.title, body: it.body, symbols: it.symbols, sourceName: it.sourceName, publishedAt: it.publishedAt });
  }
  console.log(`\nAnalysing ${picked.length} sample items...\n`);

  const { results, usages, errors: aerr } = await analyzeItems(picked, { logToDb: false });
  for (const r of results) {
    const it = picked.find((p) => p.id === r.itemId)!;
    console.log(`#${r.itemId} [${it.sourceName}] ${it.symbols.join(",")}: ${it.title.slice(0, 95)}`);
    console.log(`   -> ${r.accepted ? "CANDIDATE" : "SKIP"} | ${r.direction} strength ${r.strength.toFixed(2)} | event: ${r.eventType} | quote verified: ${r.evidenceVerified}`);
    console.log(`   reason: ${r.rejectReason && !r.accepted ? r.rejectReason + " " : ""}${r.reason.slice(0, 220)}`);
    if (r.evidenceQuote) console.log(`   quote: "${r.evidenceQuote}"`);
  }
  const tin = usages.reduce((s, u) => s + u.tokensIn, 0), tout = usages.reduce((s, u) => s + u.tokensOut, 0), cost = usages.reduce((s, u) => s + u.costUsd, 0);
  console.log(`\nLLM usage: ${usages.length} call(s), ${tin} tokens in, ${tout} out, est. cost $${cost.toFixed(4)}. Errors: ${aerr.length ? aerr.join("; ") : "none"}`);

  // ---- Fabricated-quote test: take a real item and give the analyst's answer a made-up quote ----
  const it = picked[0];
  const fake = {
    item_id: it.id, symbol: it.symbols[0], is_tradeable_event: true, event_type: "earnings", direction: "long" as const,
    strength: 0.95, horizon_days: 2, reason: "Company reported record profits and raised guidance.",
    evidence_quote: "The company announced record quarterly profits and raised full year guidance", risks: "none",
  };
  const checked = checkResult(it, fake);
  console.log(`\nFABRICATED QUOTE TEST on ${it.symbols[0]}:`);
  console.log(`  quote: "${fake.evidence_quote}"`);
  console.log(`  found in the article text? ${verifyQuote(fake.evidence_quote, it.title + " " + it.body)}`);
  console.log(`  accepted as a candidate? ${checked.accepted}  (${checked.rejectReason})`);
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
