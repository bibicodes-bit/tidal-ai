import { randomBytes } from "node:crypto";

/**
 * Periodic polling scheduler. It calls TIDAL's own /api/cron/monitor endpoint
 * with a random per-process token, so scheduled checks run through exactly the
 * same code path (and limits) as an external cron job.
 */
const g = globalThis as unknown as {
  __tidalMonitor?: { timer: NodeJS.Timeout; token: string };
};

export function internalMonitorToken(): string | null {
  return g.__tidalMonitor?.token ?? null;
}

export function startMonitorScheduler(intervalSeconds: number) {
  if (g.__tidalMonitor) return; // already running (dev hot reload)
  const token = randomBytes(24).toString("hex");
  let running = false;
  const port = process.env.PORT ?? "3000";
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/cron/monitor`, {
        headers: { "x-tidal-internal": token },
        cache: "no-store",
      });
      const body = (await res.json().catch(() => null)) as {
        checked?: number;
        triggered?: number;
      } | null;
      if (res.ok)
        console.log(
          `[tidal] monitor: checked ${body?.checked ?? 0} rule(s), ${body?.triggered ?? 0} alert(s)`,
        );
      else console.warn(`[tidal] monitor run failed with HTTP ${res.status}`);
    } catch (e) {
      console.warn(
        "[tidal] monitor run failed:",
        e instanceof Error ? e.message : e,
      );
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), intervalSeconds * 1000);
  timer.unref?.();
  g.__tidalMonitor = { timer, token };
  setTimeout(() => void tick(), 15_000).unref?.();
  console.log(
    `[tidal] monitoring rules by periodic polling every ${intervalSeconds}s`,
  );
}
