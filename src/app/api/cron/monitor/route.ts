import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { requireCronAuth } from "@/lib/cron-auth";
import { runMonitor } from "@/lib/services/monitor";

/** Scheduled monitoring endpoint (periodic polling). */
export async function GET(req: NextRequest) {
  return handle(async () => {
    requireCronAuth(req.headers);
    return { ranAt: new Date().toISOString(), ...(await runMonitor()) };
  });
}
