-- Initial rules (version 1) and starting source priors.

insert into rules_versions (rules, note)
select '{
  "max_position_pct": 10,
  "target_position_pct": 5,
  "min_cash_pct": 10,
  "max_hold_trading_days": 3,
  "max_concurrent_positions": 12,
  "min_conviction": 0.35,
  "blocked_symbols": [],
  "blocked_sectors": [],
  "allowed_sources": [],
  "trading_enabled": true,
  "extra_notes": ""
}'::jsonb, 'Initial rules from the brief'
where not exists (select 1 from rules_versions);

-- Priors: filings and company press releases 0.7, wires 0.6, general news 0.5 (brief section 8.1).
insert into sources (name, type, url, prior_trust, trust) values
  ('SEC EDGAR 8-K',        'filing',        'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K', 0.7, 0.7),
  ('Company press release','press_release', null,                                                                 0.7, 0.7),
  ('Newswire (via Alpaca)','wire',          'https://data.alpaca.markets/v1beta1/news',                           0.6, 0.6),
  ('General news (Alpaca)','news',          'https://data.alpaca.markets/v1beta1/news',                           0.5, 0.5)
on conflict (name) do nothing;

-- 14 families, each 1/14 of the portfolio by default.
insert into families (name, share_pct)
select 'Family ' || g, round(100.0 / 14, 4) from generate_series(1, 14) g
where not exists (select 1 from families);
