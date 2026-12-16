// Sends mail from the dedicated Gmail account over SMTP (app password). Every outgoing mail is logged to `emails`.
import nodemailer from "nodemailer";
import { getSql } from "./db";

export async function sendMail(opts: { to: string; subject: string; text: string; html?: string; inReplyTo?: string; kind?: string }) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD not set");
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  const info = await transport.sendMail({
    from: `Anchorline Pilot <${user}>`,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
    ...(opts.inReplyTo ? { inReplyTo: opts.inReplyTo, references: opts.inReplyTo } : {}),
  });
  try {
    const sql = getSql();
    await sql`insert into emails (direction, message_id, from_addr, subject, class, action_taken, body_excerpt)
              values ('out', ${info.messageId}, ${user}, ${opts.subject}, ${opts.kind ?? "report"}, 'sent', ${opts.text.slice(0, 500)})
              on conflict (message_id) do nothing`;
  } catch { /* logging must not stop the email from counting as sent */ }
  return info.messageId as string;
}
