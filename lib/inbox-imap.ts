import { dateStr } from "./dates";
// Real inbox: IMAP in, SMTP out, Postgres for rules and logs. The decision logic lives in lib/inbox.ts.
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { getSql } from "./db";
import { getConfig } from "./env";
import { loadRules } from "./ledger";
import { sendMail } from "./mailer";
import * as alpaca from "./alpaca";
import { handleEmail, type InboxCtx, type InboundMail, type Outcome } from "./inbox";
import type { Rules } from "./rules";

export function dbInboxCtx(): InboxCtx {
  const sql = getSql();
  return {
    controlFrom: getConfig().controlFrom,
    loadRules,
    async saveRules(rules: Rules, mail: InboundMail, note: string) {
      const r = await sql`insert into rules_versions (rules, source_email_id, raw_text, note)
        values (${JSON.stringify(rules)}::jsonb, ${mail.messageId}, ${mail.body.slice(0, 4000)}, ${note}) returning id`;
      return r[0].id as number;
    },
    async logEmail(mail, cls, action) {
      await sql`insert into emails (direction, message_id, from_addr, subject, class, action_taken, body_excerpt)
        values ('in', ${mail.messageId}, ${mail.from}, ${mail.subject}, ${cls}, ${action}, ${mail.body.slice(0, 500)})
        on conflict (message_id) do nothing`;
    },
    async seen(messageId) {
      return (await sql`select 1 from emails where message_id = ${messageId} and direction = 'in'`).length > 0;
    },
    async reply(to, mail, subject, text) {
      await sendMail({ to, subject, text, inReplyTo: mail.messageId, kind: "reply" });
    },
    async statusText() {
      const { id, rules } = await loadRules();
      const open = await sql`select symbol, qty, entry_date, planned_exit_date from trades where status in ('planned','open') and dry_run = false order by planned_exit_date`;
      const done = await sql`select count(*)::int as n, coalesce(sum(pnl_usd),0)::float as pnl from trades where status = 'closed' and dry_run = false`;
      let acct = "Account figures unavailable right now.";
      try { const a = await alpaca.getAccount(); acct = `Portfolio value $${Number(a.equity).toLocaleString()}, cash $${Number(a.cash).toLocaleString()}.`; } catch { /* reported as unavailable */ }
      return [
        `Status: rules version ${id} are active (max ${rules.max_position_pct}% per stock, hold at most ${rules.max_hold_trading_days} trading days, cash floor ${rules.min_cash_pct}%, trading ${rules.trading_enabled && !rules.liquidate_all ? "on" : "OFF"}).`,
        acct,
        `Open trades: ${open.length ? open.map((o) => `${o.symbol} x${o.qty} (sell by ${dateStr(o.planned_exit_date)})`).join(", ") : "none"}.`,
        `Completed trades: ${done[0].n} (net P&L $${Number(done[0].pnl).toFixed(2)}).`,
      ].join("\n");
    },
  };
}

/** Reads unseen mail, handles each message, marks it read. Safe to run often: processed ids are skipped. */
export async function processInbox(): Promise<{ checked: number; outcomes: Outcome[]; error?: string }> {
  const user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD not set");
  const ctx = dbInboxCtx();
  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user, pass }, logger: false });
  const outcomes: Outcome[] = [];
  let checked = 0;
  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = (await client.search({ seen: false }, { uid: true })) || [];
      for (const uid of uids) {
        const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!msg || !msg.source) continue;
        const p = await simpleParser(msg.source);
        checked++;
        const mail: InboundMail = {
          messageId: p.messageId ?? `no-id-${uid}`,
          from: p.from?.text ?? "",
          subject: p.subject ?? "(no subject)",
          body: (p.text ?? "").slice(0, 8000),
          authResults: String(p.headers.get("authentication-results") ?? ""),
          date: p.date,
        };
        try { outcomes.push(await handleEmail(mail, ctx)); }
        catch (e) { outcomes.push({ class: "error", action: (e as Error).message.slice(0, 120) }); continue; } // leave unread to retry
        await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
      }
    } finally { lock.release(); }
  } finally { await client.logout(); }
  return { checked, outcomes };
}
