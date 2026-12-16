import { timingSafeEqual } from "node:crypto";

/** Cron endpoints require `Authorization: Bearer <CRON_SECRET>`. Dashboards and /health stay public. */
export function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}
