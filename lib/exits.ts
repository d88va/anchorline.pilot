// EXIT MANAGER: decides what to sell in the exit run. Pure code: the LLM has no say.
import { ABSOLUTE_MAX_POSITION_PCT, type Rules } from "./rules";
import { addTradingDays } from "./calendar";

export type OpenTrade = { id: number; symbol: string; qty: number; entryDate: string; plannedExitDate: string; sector?: string };
export type PositionInfo = { symbol: string; qty: number; price: number };

export type ExitAction = {
  kind: "close" | "trim";
  tradeId: number;
  symbol: string;
  qty: number;
  reason: string;
};

export function planExits(args: {
  trades: OpenTrade[];
  positions: PositionInfo[];
  rules: Rules;
  equity: number;
  today: string;
  windowEnd: string;
  tradingDays: string[];
}): ExitAction[] {
  const { trades, positions, rules, equity, today, windowEnd, tradingDays } = args;
  const actions: ExitAction[] = [];
  const maxPct = Math.min(rules.max_position_pct, ABSOLUTE_MAX_POSITION_PCT);

  for (const t of trades) {
    const pos = positions.find((p) => p.symbol === t.symbol);
    if (!pos) continue; // no shares held (buy never filled): nothing to sell; reconcile will cancel the trade
    const qty = Math.min(pos.qty, t.qty);
    if (qty <= 0) continue;

    // The deadline is the earlier of the stored one and "entry + current max hold" (so a tightened rule applies at once).
    const deadline = [t.plannedExitDate, addTradingDays(t.entryDate, rules.max_hold_trading_days, tradingDays)].sort()[0];

    let reason: string | null = null;
    if (today >= windowEnd) reason = `Final day of the pilot (${windowEnd}): flatten everything so every trade is completed.`;
    else if (rules.liquidate_all) reason = "Instruction to sell everything is active in the rules.";
    else if (today >= deadline) reason = `Hold limit reached: deadline ${deadline} (max ${rules.max_hold_trading_days} trading days).`;
    else if (rules.blocked_symbols.includes(t.symbol)) reason = `${t.symbol} is now on the blocked list.`;
    else if (t.sector && rules.blocked_sectors.includes(t.sector.toLowerCase())) reason = `Sector "${t.sector}" is now blocked.`;

    if (reason) { actions.push({ kind: "close", tradeId: t.id, symbol: t.symbol, qty, reason }); continue; }

    // Drift trim: a holding can grow past the cap after a price jump. Sell down to the cap.
    if (pos && equity > 0) {
      const cap = (equity * maxPct) / 100;
      const value = pos.qty * pos.price;
      if (value > cap) {
        const sell = Math.min(pos.qty, Math.ceil((value - cap) / pos.price));
        actions.push({ kind: "trim", tradeId: t.id, symbol: t.symbol, qty: sell, reason: `Cap trim: ${t.symbol} is ${((value / equity) * 100).toFixed(1)}% of the portfolio, above the ${maxPct}% cap.` });
      }
    }
  }
  return actions;
}
