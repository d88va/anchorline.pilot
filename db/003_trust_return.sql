-- Record the trade's return next to each trust change so the dashboard can show why trust moved.
alter table trust_history add column if not exists return_pct numeric;
alter table trust_history add column if not exists won boolean;
-- One trust update per trade, ever (stops a double reconcile from counting a trade twice).
create unique index if not exists one_trust_update_per_trade on trust_history (trade_id) where trade_id is not null;
