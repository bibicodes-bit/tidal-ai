/** Describes how monitoring runs, so the UI can label it honestly. */
export function monitoringStatus() {
  const interval = Number(process.env.TIDAL_MONITOR_INTERVAL_SECONDS ?? 0);
  const cron = Boolean(process.env.CRON_SECRET);
  return {
    mode:
      interval > 0
        ? ("polling" as const)
        : cron
          ? ("cron" as const)
          : ("on_demand" as const),
    intervalSeconds: interval > 0 ? interval : null,
    cronConfigured: cron,
    description:
      interval > 0
        ? `Rules are checked by periodic polling every ${Math.round(interval / 60)} minute(s) while the server runs. This is not live streaming.`
        : cron
          ? "Rules are checked when the scheduled cron endpoint runs (periodic polling). This is not live streaming."
          : "Automatic checks are off. Use “Check now” or set TIDAL_MONITOR_INTERVAL_SECONDS / CRON_SECRET.",
  };
}
