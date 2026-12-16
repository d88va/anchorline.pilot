-- Anchorline pilot schema. All timestamps are UTC (timestamptz); the UI converts to IST.

-- Versioned rules: never overwritten, a change inserts a new row.
create table if not exists rules_versions (
  id              serial primary key,
  effective_from  timestamptz not null default now(),
  source_email_id text,                 -- emails.message_id that caused it (null for the initial row)
  raw_text        text,                 -- the original email text, kept for audit
  rules           jsonb not null,       -- max_position_pct, min_cash_pct, ... see section 3 of the brief
  note            text,
  created_at      timestamptz not null default now()
);

create table if not exists sources (
  id          serial primary key,
  name        text not null unique,
  type        text not null,            -- filing | press_release | wire | news | macro
  url         text,
  prior_trust numeric not null default 0.5,
  trust       numeric not null default 0.5 check (trust >= 0.1 and trust <= 1.0),
  n_trades    int not null default 0,
  n_wins      int not null default 0,
  enabled     boolean not null default true
);

create table if not exists news_items (
  id             serial primary key,
  source_id      int references sources(id),
  url            text not null,
  url_hash       text not null unique,  -- dedupe key
  title          text not null,
  body_excerpt   text,
  symbols        text[] not null default '{}',
  published_at   timestamptz,
  fetched_at     timestamptz not null default now()
);

create table if not exists runs (
  id               serial primary key,
  run_key          text not null unique,  -- e.g. 2026-12-14:morning, stops duplicate cron fires
  type             text not null,
  status           text not null default 'running',
  dry_run          boolean not null default false,
  rules_version_id int references rules_versions(id),
  started_at       timestamptz not null default now(),
  finished_at      timestamptz,
  items_seen       int not null default 0,
  candidates       int not null default 0,
  orders_placed    int not null default 0,
  tokens_in        int not null default 0,
  tokens_out       int not null default 0,
  cost_usd         numeric not null default 0,
  errors           jsonb not null default '[]'
);

create table if not exists llm_calls (
  id         serial primary key,
  run_id     int references runs(id),
  purpose    text not null,
  model      text not null,
  tokens_in  int not null default 0,
  tokens_out int not null default 0,
  cost_usd   numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists analyses (
  id                 serial primary key,
  news_item_id       int not null references news_items(id),
  run_id             int references runs(id),
  symbol             text not null,
  is_tradeable_event boolean not null,
  event_type         text,
  direction          text not null check (direction in ('long','skip')),
  strength           numeric not null check (strength >= 0 and strength <= 1),
  horizon_days       int,
  reason             text not null,
  evidence_quote     text,
  evidence_verified  boolean not null default false,  -- set by code, not the LLM
  risks              text,
  created_at         timestamptz not null default now()
);

-- Every trade must come from one news item, with reason, quote and link (NOT NULL = enforced in the DB).
create table if not exists trades (
  id               serial primary key,
  symbol           text not null,
  status           text not null default 'planned' check (status in ('planned','open','closed','cancelled')),
  news_item_id     int not null references news_items(id),
  analysis_id      int references analyses(id),
  source_id        int not null references sources(id),
  rules_version_id int not null references rules_versions(id),
  reason           text not null,
  evidence_quote   text not null,
  news_url         text not null,
  conviction       numeric not null,
  qty              int,
  planned_exit_date date not null,
  entry_date       date,
  exit_date        date,
  entry_price      numeric,
  exit_price       numeric,
  pnl_usd          numeric,
  return_pct       numeric,
  exit_reason      text,
  dry_run          boolean not null default false,
  created_at       timestamptz not null default now()
);
-- Max one live position per symbol.
create unique index if not exists one_live_trade_per_symbol
  on trades (symbol) where status in ('planned','open') and dry_run = false;

create table if not exists orders (
  id              serial primary key,
  trade_id        int not null references trades(id),
  side            text not null check (side in ('buy','sell')),
  client_order_id text not null unique,   -- anch-<trade_id>-<buy|sell>: also stops double orders
  alpaca_order_id text,
  status          text,
  qty             int,
  order_type      text not null default 'market',
  dry_run         boolean not null default false,
  submitted_at    timestamptz not null default now(),
  raw             jsonb
);

create table if not exists fills (
  id        serial primary key,
  order_id  int not null references orders(id),
  qty       numeric not null,
  price     numeric not null,
  filled_at timestamptz not null
);

create table if not exists decision_log (
  id           serial primary key,
  run_id       int references runs(id),
  symbol       text,
  news_item_id int references news_items(id),
  action       text not null,   -- skip | order | exit | trim | rule_change | source_prior | note
  reason       text not null,   -- plain English
  created_at   timestamptz not null default now()
);

create table if not exists emails (
  id          serial primary key,
  direction   text not null check (direction in ('in','out')),
  message_id  text unique,
  from_addr   text,
  subject     text,
  class       text,             -- rule_change | question | noise | ignored_untrusted | refused
  action_taken text,
  body_excerpt text,
  created_at  timestamptz not null default now()
);

create table if not exists trust_history (
  id           serial primary key,
  source_id    int not null references sources(id),
  trade_id     int references trades(id),
  trust_before numeric not null,
  trust_after  numeric not null,
  created_at   timestamptz not null default now()
);

create table if not exists families (
  id        serial primary key,
  name      text not null,
  share_pct numeric not null   -- config value, default 100/14
);

-- Simple lock rows so a duplicate cron fire cannot run twice.
create table if not exists locks (
  key        text primary key,
  locked_at  timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Dashboard chart data (written by reconcile).
create table if not exists portfolio_snapshots (
  id         serial primary key,
  taken_at   timestamptz not null default now(),
  equity     numeric not null,
  cash       numeric not null,
  note       text
);
