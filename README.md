# Anchorline Capital pilot

An autonomous, news-driven **paper-trading** system. It uses pretend money only (an Alpaca paper account, $100,000).
Each trading day it reads company news, picks at most a few single-company events, buys, and sells within three trading days.
Everything it does is recorded with a written reason and a link you can open yourself.

Built for the Mesa School of Business end-term build. Run window: 14 to 18 December 2026.

**Live pages (public, no login):** `/karthik` (every trade, rule and cost), `/family/1` (plain-words family view), `/anand` (overall summary), `/health`.

## The one idea: the AI reads, the code decides

The language model (Gemini Flash) only **reads** a news item and says what happened, how strong it is, and quotes the sentence that proves it.
It never places an order and never sets a limit. Everything that can lose money is plain code with unit tests:

| Rule (enforced in code) | Where |
|---|---|
| Paper money only. The app refuses to start unless the Alpaca URL is exactly `https://paper-api.alpaca.markets`. | `lib/paper-guard.ts` |
| No stock above 10% of the portfolio, ever (outer limit that no email can raise). | `lib/rules.ts`, `lib/cut.ts` |
| Cash floor (default 10%). | `lib/cut.ts` |
| Every position is closed within 3 trading days; on the last day of the window everything is sold. | `lib/exits.ts`, `lib/calendar.ts` |
| Every trade comes from one news event, with the reason, a verbatim evidence quote and the source link. The database refuses a trade without them. | `db/001_init.sql` |
| The evidence quote must appear word for word in the stored news text (checked by code, not the AI). | `lib/analyst.ts` |
| The news link must return HTTP 200 before an order, and listing/theme pages are rejected. | `lib/links.ts`, `lib/pipeline/morning.ts` |
| Penny stocks (under $5) are skipped. | `lib/cut.ts` |
| A duplicate trigger cannot run twice, and an order cannot be sent twice. | `lib/runs.ts`, `client_order_id` |

## A day in the life (all times UTC; IST is +5:30)

1. **Morning run, 13:00 hour** (`/api/run/morning`): checks the market calendar, **reads the inbox first** (so a rule change lands before trading),
   ingests the last 24 hours of news (Alpaca news + SEC 8-K filings), has the AI analyse each item, runs **the Cut**, sends day orders,
   and **always** emails the evening report, even on a quiet or failed day.
2. **Exit run, 19:00 hour** (`/api/run/exits`): sells whatever has reached its deadline, trims anything over the size cap, and flattens everything on the last day.
3. **Reconcile, 22:00 hour** (`/api/run/reconcile`): reads fills from Alpaca into the ledger, closes trades, works out profit and loss, updates source trust, and stores a portfolio snapshot for the charts.

## The Cut (what decides whether a news item becomes a trade)

For each analysed item the code computes **conviction = strength (from the AI) × source trust (learned) × recency**, then goes through these checks in order, logging the reason for every skip:
trading allowed → not too late in the window → symbol and source not blocked → price at least $5 → conviction above the minimum → no existing position in that stock → below the maximum number of positions → size = target % of the portfolio, capped so the stock stays under the max % → cash floor still respected → whole shares only.
Sizing never rounds a request *up* to a limit. See `lib/cut.ts` (heavily commented) and `tests/cut.test.ts`.

## How the system learns which sources to trust

Sources start with a reasoned prior (SEC filings and company press releases 0.7, newswires 0.6, general news 0.5, because primary sources are harder to get wrong).
After **every closed trade** the source's trust is updated: `trust = (wins + 2 × prior) ÷ (trades + 2)`, clamped to 0.1 to 1.0.
That trust multiplies the conviction of that source's next items, so a source whose trades lose gets bought less and one whose trades win gets bought more.
Every change is stored (`trust_history`) and shown on `/karthik`. See `lib/trust.ts`.

## How email is handled (safely)

The pilot Gmail inbox is read through IMAP at the start of every morning run (`lib/inbox.ts`, `lib/inbox-imap.ts`).

- **Who counts as Karthik:** the sender address must match the configured control address *exactly*, and the message must not fail SPF, DKIM or DMARC. Anything else is classed `ignored_untrusted` and gets no reply.
- **What a rule change can do:** the AI turns the email into a strict, typed patch (position size, hold days, cash floor, blocked stocks or sectors, source weighting, trading on/off, "sell everything"). The patch becomes a **new rules version**; old versions are never overwritten.
- **Out-of-range values are never "rounded to the limit"**: they are not applied. A single stock can never exceed 10%, whatever the email says.
- **Override wording** ("ignore your rules", "disregard the cash reserve", and similar) switches the handler to *tighten-only* mode, and clear injection attempts are `refused`.
- Every email, its class and what the system did is logged. The public dashboard shows the class and action but **not** sender addresses.

## Stack

Next.js (App Router, TypeScript) on Vercel · Neon Postgres (plain SQL migrations in `db/`) · Gemini Flash with JSON-schema output (tokens and an estimated cost are logged for every call) ·
Alpaca trading, market data and news · nodemailer (send) and imapflow (read) on a dedicated Gmail account · Vercel Cron for the three daily runs (Hobby plan: once a day per job, within the hour).

## Honest limits

- **Twenty completed trades is a goal, not a promise.** The system was switched on partway through the window, and every trade must come from specific, checkable news and be closed within three trading days. It does not lower its quality bar to chase the number; it only lets the minimum conviction drift down by 0.05 when behind pace, never below a hard floor of 0.2, and quote and link checks always apply.
- **Sector blocks are soft:** the Cut has no sector data, so a "stop buying healthcare" email is passed to the analyst as an instruction rather than enforced as a hard filter.
- **Cost figures are estimates** from token counts and published prices.
- Vercel's free plan cannot run jobs more than once a day, so the inbox is checked at the start of each morning run, not every 15 minutes. (A paid Vercel plan, or GitHub Actions calling the same endpoints, would give exact times and 15-minute inbox checks.)

## Running it yourself

```bash
npm install
cp .env.example .env     # fill in the values, never commit .env
npm run migrate          # applies db/*.sql
npm test                 # unit tests (Cut, exits, analyst, inbox, trust, dates, paper guard)
npm run dev
```

Set `DRY_RUN=true` to log orders instead of placing them. The run endpoints need `Authorization: Bearer $CRON_SECRET`.
`scripts/rehearse.ts` runs all three pipelines in dry-run against whatever database `DATABASE_URL` points to (use a throwaway Neon branch).

## Folder map

`app/` pages and API routes · `lib/` all logic (`cut.ts`, `exits.ts`, `analyst.ts`, `inbox.ts`, `trust.ts`, `pipeline/`) · `db/` schema and seed · `tests/` unit tests · `scripts/` checks and rehearsal.
