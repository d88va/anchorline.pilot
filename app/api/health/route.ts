import { NextResponse } from "next/server";
import { getHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const h = await getHealth();
  return NextResponse.json(h, { status: h.paper_only ? 200 : 503 });
}
