import { NextResponse } from "next/server";
import { isAuthorized } from "./auth";

/** Wraps a pipeline in the Bearer-token check and a JSON response. Errors never leak secrets. */
export function cronRoute(fn: () => Promise<unknown>) {
  const handler = async (req: Request) => {
    if (!isAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    try { return NextResponse.json(await fn()); }
    catch (e) { return NextResponse.json({ status: "error", error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }, { status: 500 }); }
  };
  return { GET: handler, POST: handler };
}
