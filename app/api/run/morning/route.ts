import { cronRoute } from "@/lib/cron-route";
import { runMorning } from "@/lib/pipeline/morning";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export const { GET, POST } = cronRoute(runMorning);
