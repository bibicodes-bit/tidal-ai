import { handle } from "@/lib/api";
import { isAdmin } from "@/lib/admin";
import {
  getClientStats,
  getPlan,
  isCoinGeckoConfigured,
} from "@/lib/coingecko/client";
import { getKeyUsage } from "@/lib/coingecko/endpoints";
import { llmStatus } from "@/lib/agent/provider";
import { monitoringSetupHint, monitoringStatus } from "@/lib/monitoring-status";
import { getStore, isSupabaseConfigured } from "@/lib/store";

/**
 * Configuration status. Never includes secret values.
 * Everyone gets a minimal view (is AI on, how monitoring runs); the full
 * operational view (plan, credits, storage, setup hints) is admin-only.
 */
export async function GET() {
  return handle(async () => {
    const llm = llmStatus();
    const monitoring = monitoringStatus();
    if (!(await isAdmin())) {
      return {
        admin: false as const,
        llm: { configured: llm.configured },
        monitoring: {
          mode: monitoring.mode,
          intervalSeconds: monitoring.intervalSeconds,
          description: monitoring.description,
        },
      };
    }
    const usage = isCoinGeckoConfigured()
      ? await getKeyUsage().catch(() => null)
      : null;
    return {
      admin: true as const,
      coingecko: {
        configured: isCoinGeckoConfigured(),
        plan: getPlan(),
        reachable: Boolean(usage),
        rateLimitPerMinute: usage?.data.rate_limit_request_per_minute ?? null,
        remainingMonthlyCalls:
          usage?.data.current_remaining_monthly_calls ?? null,
        client: getClientStats(),
      },
      llm,
      storage: {
        kind: getStore().kind,
        supabaseConfigured: isSupabaseConfigured(),
      },
      monitoring: { ...monitoring, setupHint: monitoringSetupHint() },
      sessionSecretConfigured: Boolean(
        process.env.TIDAL_SESSION_SECRET &&
        process.env.TIDAL_SESSION_SECRET.length >= 32,
      ),
    };
  });
}
