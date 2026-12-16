// Alpaca PAPER trading + market data. Every call goes through assertPaper(): live trading is impossible.
import { assertPaper } from "./paper-guard";

const DATA_URL = "https://data.alpaca.markets";

function headers() {
  const key = process.env.ALPACA_KEY;
  const secret = process.env.ALPACA_SECRET;
  if (!key || !secret) throw new Error("ALPACA_KEY / ALPACA_SECRET not set");
  return { "APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret, "Content-Type": "application/json" };
}

/** fetch with 2 retries on network errors and 5xx/429 (brief: "retry twice, continue with what works"). */
async function request<T>(base: "trading" | "data", path: string, init: RequestInit = {}): Promise<T> {
  const root = base === "trading" ? assertPaper(process.env.ALPACA_BASE_URL) : DATA_URL;
  // Even the data host is only called after the paper guard has passed.
  if (base === "data") assertPaper(process.env.ALPACA_BASE_URL);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${root}${path}`, { ...init, headers: { ...headers(), ...(init.headers ?? {}) } });
      if (res.status === 429 || res.status >= 500) throw new Error(`Alpaca ${res.status} on ${path}`);
      if (!res.ok) {
        const body = await res.text();
        throw Object.assign(new Error(`Alpaca ${res.status} on ${path}: ${body.slice(0, 200)}`), { noRetry: true });
      }
      return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
    } catch (e) {
      lastErr = e;
      if ((e as { noRetry?: boolean }).noRetry) throw e;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export type Account = { status: string; equity: string; last_equity: string; cash: string; buying_power: string; portfolio_value: string; trading_blocked: boolean };
export type Clock = { timestamp: string; is_open: boolean; next_open: string; next_close: string };
export type CalendarDay = { date: string; open: string; close: string };
export type Position = { symbol: string; qty: string; market_value: string; avg_entry_price: string; current_price: string; unrealized_pl: string };
export type Order = { id: string; client_order_id: string; symbol: string; side: string; qty: string | null; status: string; type: string; filled_qty: string; filled_avg_price: string | null; filled_at: string | null; limit_price: string | null };
export type Asset = { symbol: string; tradable: boolean; status: string; exchange: string; fractionable: boolean };

export const getAccount = () => request<Account>("trading", "/v2/account");
export const getClock = () => request<Clock>("trading", "/v2/clock");
export const getCalendar = (start: string, end: string) =>
  request<CalendarDay[]>("trading", `/v2/calendar?start=${start}&end=${end}`);
export const getPositions = () => request<Position[]>("trading", "/v2/positions");
export const getOrder = (id: string) => request<Order>("trading", `/v2/orders/${id}`);
export const listOrders = (status: "open" | "closed" | "all" = "all", limit = 50) =>
  request<Order[]>("trading", `/v2/orders?status=${status}&limit=${limit}&direction=desc`);
export const getAsset = (symbol: string) => request<Asset>("trading", `/v2/assets/${encodeURIComponent(symbol)}`);

/** Active, tradable US equity? (Used before analysing a news item.) Returns false on 404. */
export async function isTradable(symbol: string): Promise<boolean> {
  try {
    const a = await getAsset(symbol);
    return a.tradable && a.status === "active";
  } catch {
    return false;
  }
}

export async function getLastPrice(symbol: string): Promise<number> {
  const r = await request<{ trade: { p: number } }>("data", `/v2/stocks/${encodeURIComponent(symbol)}/trades/latest?feed=iex`);
  return r.trade.p;
}

export type NewsArticle = {
  id: number; headline: string; summary: string; content?: string; url: string | null;
  symbols: string[]; source: string; author?: string; created_at: string;
};
/** Alpaca news (data API). `start` is an ISO timestamp. Follows up to `pages` pages. */
export async function getNews(start: string, limit = 50, pages = 2): Promise<NewsArticle[]> {
  const out: NewsArticle[] = [];
  let token: string | null = null;
  for (let i = 0; i < pages; i++) {
    const q = new URLSearchParams({ start, limit: String(limit), sort: "desc", include_content: "true" });
    if (token) q.set("page_token", token);
    const r: { news: NewsArticle[]; next_page_token: string | null } = await request("data", `/v1beta1/news?${q}`);
    out.push(...r.news);
    token = r.next_page_token;
    if (!token) break;
  }
  return out;
}

export type OrderRequest = {
  symbol: string;
  side: "buy" | "sell";
  qty: number; // whole shares
  clientOrderId: string; // anch-<trade_id>-<buy|sell>
  type?: "market" | "limit";
  limitPrice?: number;
};

/** Places a paper order. With DRY_RUN=true nothing is sent; a fake result is returned and the caller logs it. */
export async function placeOrder(o: OrderRequest): Promise<{ order: Order | null; dryRun: boolean }> {
  if (!Number.isInteger(o.qty) || o.qty <= 0) throw new Error(`Invalid qty ${o.qty}: whole shares only`);
  if (process.env.DRY_RUN === "true") return { order: null, dryRun: true };
  const body: Record<string, unknown> = {
    symbol: o.symbol,
    qty: String(o.qty),
    side: o.side,
    type: o.type ?? "market",
    time_in_force: "day",
    client_order_id: o.clientOrderId,
  };
  if (o.type === "limit") body.limit_price = String(o.limitPrice);
  const order = await request<Order>("trading", "/v2/orders", { method: "POST", body: JSON.stringify(body) });
  return { order, dryRun: false };
}

export const cancelOrder = (id: string) => request<void>("trading", `/v2/orders/${id}`, { method: "DELETE" });
