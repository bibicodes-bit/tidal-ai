import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api";
import { internalMonitorToken } from "@/lib/monitor-scheduler";
import { runMonitor } from "@/lib/services/monitor";

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Scheduled monitoring endpoint (periodic polling). Called by:
 *  - an external scheduler / Vercel Cron with `Authorization: Bearer $CRON_SECRET`
 *  - TIDAL's in-process scheduler (TIDAL_MONITOR_INTERVAL_SECONDS) with a per-process token
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const secret = process.env.CRON_SECRET;
    const internal = internalMonitorToken();
    const auth = req.headers.get("authorization") ?? "";
    const okCron = Boolean(secret) && safeEqual(auth, `Bearer ${secret}`);
    const okInternal =
      Boolean(internal) &&
      safeEqual(req.headers.get("x-tidal-internal") ?? "", internal!);
    if (!okCron && !okInternal)
      throw new HttpError(401, "UNAUTHORIZED", "Invalid cron credentials.");
    return { ranAt: new Date().toISOString(), ...(await runMonitor()) };
  });
}
