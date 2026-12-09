import { handle } from "@/lib/api";
import {
  getClientStats,
  getPlan,
  isCoinGeckoConfigured,
} from "@/lib/coingecko/client";
import { getKeyUsage } from "@/lib/coingecko/endpoints";
import { llmStatus } from "@/lib/agent/provider";
import { monitoringStatus } from "@/lib/monitoring-status";
import { getStore, isSupabaseConfigured } from "@/lib/store";

/** Configuration status — booleans only, never secret values. */
export async function GET() {
  return handle(async () => {
    const usage = isCoinGeckoConfigured()
      ? await getKeyUsage().catch(() => null)
      : null;
    return {
      coingecko: {
        configured: isCoinGeckoConfigured(),
        plan: getPlan(),
        reachable: Boolean(usage),
        rateLimitPerMinute: usage?.data.rate_limit_request_per_minute ?? null,
        remainingMonthlyCalls:
          usage?.data.current_remaining_monthly_calls ?? null,
        client: getClientStats(),
      },
      llm: llmStatus(),
      storage: {
        kind: getStore().kind,
        supabaseConfigured: isSupabaseConfigured(),
      },
      monitoring: monitoringStatus(),
      sessionSecretConfigured: Boolean(
        process.env.TIDAL_SESSION_SECRET &&
        process.env.TIDAL_SESSION_SECRET.length >= 32,
      ),
    };
  });
}
