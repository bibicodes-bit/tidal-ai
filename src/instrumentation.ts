/**
 * Optional in-process scheduler for monitoring rules (periodic polling).
 * Enabled when TIDAL_MONITOR_INTERVAL_SECONDS is set (minimum 60).
 * For serverless deployments use the cron route instead (see vercel.json).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const seconds = Number(process.env.TIDAL_MONITOR_INTERVAL_SECONDS ?? 0);
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  const { startMonitorScheduler } = await import("./lib/monitor-scheduler");
  startMonitorScheduler(Math.max(60, seconds));
}
