import { cronRoute } from "@/lib/cron-route";
import { runReconcile } from "@/lib/pipeline/reconcile";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
export const { GET, POST } = cronRoute(runReconcile);
