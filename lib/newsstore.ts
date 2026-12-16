// Saves news items and analyses to the DB (the audit trail behind every trade).
import { getSql } from "./db";
import { urlHash, type RawItem } from "./ingest";
import type { AnalysisResult } from "./analyst";

/** Inserts new items (deduped by URL hash). Returns every item with its DB id and source id, and which were new. */
export async function saveItems(items: RawItem[]) {
  const sql = getSql();
  const sources = await sql`select id, name from sources`;
  const sid = new Map(sources.map((s) => [s.name as string, s.id as number]));
  const out: { id: number; sourceId: number; isNew: boolean; item: RawItem }[] = [];
  for (const it of items) {
    const sourceId = sid.get(it.sourceName);
    if (!sourceId) continue;
    const h = urlHash(it.url);
    const ins = await sql`
      insert into news_items (source_id, url, url_hash, title, body_excerpt, symbols, published_at)
      values (${sourceId}, ${it.url}, ${h}, ${it.title}, ${it.body}, ${it.symbols}, ${it.publishedAt})
      on conflict (url_hash) do nothing returning id`;
    if (ins.length) out.push({ id: ins[0].id as number, sourceId, isNew: true, item: it });
    else {
      const ex = await sql`select id from news_items where url_hash = ${h}`;
      out.push({ id: ex[0].id as number, sourceId, isNew: false, item: it });
    }
  }
  return out;
}

export async function saveAnalysis(a: AnalysisResult, runId: number | null): Promise<number> {
  const sql = getSql();
  const r = await sql`
    insert into analyses (news_item_id, run_id, symbol, is_tradeable_event, event_type, direction, strength, horizon_days,
                          reason, evidence_quote, evidence_verified, risks)
    values (${a.itemId}, ${runId}, ${a.symbol}, ${a.isTradeableEvent}, ${a.eventType}, ${a.direction}, ${a.strength}, ${a.horizonDays},
            ${a.reason}, ${a.evidenceQuote}, ${a.evidenceVerified}, ${a.risks})
    returning id`;
  return r[0].id as number;
}
