import "server-only";
import { timingSafeEqual } from "node:crypto";
import { HttpError } from "./api";
import { internalMonitorToken } from "./monitor-scheduler";

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Scheduled endpoints accept either an external scheduler / Vercel Cron
 * (`Authorization: Bearer $CRON_SECRET`) or TIDAL's in-process scheduler
 * (per-process token). Constant-time comparisons.
 */
export function requireCronAuth(headers: Headers) {
  const secret = process.env.CRON_SECRET;
  const internal = internalMonitorToken();
  const okCron =
    Boolean(secret) &&
    safeEqual(headers.get("authorization") ?? "", `Bearer ${secret}`);
  const okInternal =
    Boolean(internal) &&
    safeEqual(headers.get("x-tidal-internal") ?? "", internal!);
  if (!okCron && !okInternal)
    throw new HttpError(401, "UNAUTHORIZED", "Invalid cron credentials.");
}
