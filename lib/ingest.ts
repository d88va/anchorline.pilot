// INGEST: pulls news and filings, normalises them to one shape. Each source can fail without stopping the run.
import { createHash } from "node:crypto";
import { getNews } from "./alpaca";

export type RawItem = {
  sourceName: string;   // must match a row in the `sources` table
  url: string;          // the original article/filing link (checked for HTTP 200 before any order)
  title: string;
  body: string;         // text excerpt; the evidence quote must be found in title + body
  symbols: string[];
  publishedAt: string;  // ISO, UTC
};

export const urlHash = (url: string) => createHash("sha256").update(url.trim()).digest("hex");

const stripHtml = (s: string) =>
  s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
   .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
   .replace(/\s+/g, " ").trim();

/** Which of our four sources an Alpaca article belongs to (decided by where the link points). */
export function classifyAlpacaSource(url: string): string {
  if (/prnewswire|globenewswire|businesswire|accesswire|newsfile/i.test(url)) return "Company press release";
  if (/benzinga|reuters|dowjones|marketwatch/i.test(url)) return "Newswire (via Alpaca)";
  return "General news (Alpaca)";
}

export async function fetchAlpacaItems(sinceIso: string): Promise<RawItem[]> {
  const news = await getNews(sinceIso, 50, 2);
  return news
    .filter((n) => n.url && n.symbols?.length)
    .map((n) => ({
      sourceName: classifyAlpacaSource(n.url!),
      url: n.url!,
      title: n.headline,
      body: stripHtml(`${n.summary ?? ""} ${n.content ?? ""}`).slice(0, 2500),
      symbols: n.symbols.map((s) => s.toUpperCase()),
      publishedAt: n.created_at,
    }));
}


// SEC asks automated clients to identify themselves with a contact address. It is read from the environment
// (the pilot mailbox) so it is never written into the public code.
const secHeaders = () => ({
  "User-Agent": `AnchorlinePilot/1.0 (paper trading student project; ${process.env.GMAIL_USER ?? "contact unavailable"})`,
  Accept: "application/atom+xml, application/json",
});

let tickerByCik: Map<number, string> | null = null;
async function loadTickers() {
  if (tickerByCik) return tickerByCik;
  const r = await fetch("https://www.sec.gov/files/company_tickers.json", { headers: secHeaders() });
  if (!r.ok) throw new Error(`SEC tickers ${r.status}`);
  const j = (await r.json()) as Record<string, { cik_str: number; ticker: string }>;
  tickerByCik = new Map(Object.values(j).map((v) => [v.cik_str, v.ticker]));
  return tickerByCik;
}

/** SEC EDGAR current 8-K feed. Only filings whose company maps to a ticker are kept. */
export async function fetchEdgar8K(count = 40): Promise<RawItem[]> {
  const url = `https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&company=&dateb=&owner=include&start=0&count=${count}&output=atom`;
  const res = await fetch(url, { headers: secHeaders() });
  if (!res.ok) throw new Error(`SEC EDGAR feed ${res.status}`);
  const xml = await res.text();
  const tickers = await loadTickers();
  const seen = new Set<string>();
  const items: RawItem[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const title = stripHtml(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
    const link = e.match(/<link[^>]*href="([^"]+)"/)?.[1];
    const updated = e.match(/<updated>([\s\S]*?)<\/updated>/)?.[1];
    const summary = stripHtml(e.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? "");
    const cik = Number(title.match(/\((\d{10})\)/)?.[1]);
    const ticker = tickers.get(cik);
    if (!link || !ticker || seen.has(link)) continue;
    seen.add(link);
    items.push({ sourceName: "SEC EDGAR 8-K", url: link, title, body: summary, symbols: [ticker], publishedAt: updated ?? new Date().toISOString() });
  }
  return items;
}

/** Fetch every source; a failing source is reported, never fatal. */
export async function ingestAll(sinceIso: string) {
  const items: RawItem[] = [];
  const errors: string[] = [];
  for (const [name, fn] of [["Alpaca news", () => fetchAlpacaItems(sinceIso)], ["SEC EDGAR 8-K", () => fetchEdgar8K()]] as const) {
    try { items.push(...(await fn())); } catch (e) { errors.push(`${name}: ${(e as Error).message}`); }
  }
  // Dedupe by URL hash.
  const uniq = new Map(items.map((i) => [urlHash(i.url), i]));
  return { items: [...uniq.values()], errors };
}
