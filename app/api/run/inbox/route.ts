import { NextResponse } from "next/server";
import { isAuthorized } from "@/lib/auth";
import { processInbox } from "@/lib/inbox-imap";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run(req: Request) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const r = await processInbox();
    return NextResponse.json({ ok: true, checked: r.checked, outcomes: r.outcomes.map((o) => ({ class: o.class, action: o.action, rulesVersion: o.rulesVersion })) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
export const GET = run;
export const POST = run;
