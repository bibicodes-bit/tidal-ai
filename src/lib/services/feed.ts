import "server-only";
import { CoinGeckoError } from "../coingecko/client";
import type { Observation, Severity } from "../provenance";
import { getDerivativesOverview } from "./derivatives";
import { getCexLiquidity, getLiquidityStressMonitor } from "./liquidity";
import { detectSectorMoves, detectUnusualActivity } from "./market";
import { getSolanaPoolSignals } from "./onchain";

/**
 * The Intelligence Feed: every item is produced by a deterministic detection
 * rule running on freshly retrieved CoinGecko data. Nothing is hardcoded.
 * When a module fails, the feed reports which module was unavailable.
 */

const SEV_RANK: Record<Severity, number> = {
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

interface FeedCache {
  at: number;
  value: FeedResult;
}
export interface FeedResult {
  observations: Observation[];
  modules: {
    id: string;
    label: string;
    ok: boolean;
    count: number;
    error?: string;
  }[];
  generatedAt: string;
}

const g = globalThis as unknown as {
  __tidalFeed?: FeedCache;
  __tidalFeedInflight?: Promise<FeedResult>;
  __tidalFirstSeen?: Map<string, string>;
};
const firstSeen = (g.__tidalFirstSeen ??= new Map());
const TTL_MS = 120_000;

async function run<T>(
  id: string,
  label: string,
  fn: () => Promise<T>,
  pick: (t: T) => Observation[],
) {
  try {
    const obs = pick(await fn());
    return { id, label, ok: true as const, obs };
  } catch (e) {
    return {
      id,
      label,
      ok: false as const,
      obs: [] as Observation[],
      error: e instanceof CoinGeckoError ? e.publicMessage : "Module failed",
    };
  }
}

async function build(): Promise<FeedResult> {
  const results = await Promise.all([
    run(
      "derivatives",
      "Derivatives positioning",
      () => getDerivativesOverview(60),
      (r) => r.observations,
    ),
    run(
      "sectors",
      "Sector performance",
      () => detectSectorMoves(),
      (r) => r,
    ),
    run(
      "activity",
      "Trading activity",
      () => detectUnusualActivity(),
      (r) => r,
    ),
    run(
      "solana_pools",
      "Solana pools",
      () => getSolanaPoolSignals(),
      (r) => r.observations,
    ),
    run(
      "liquidity",
      "Liquidity stress",
      () => getLiquidityStressMonitor(),
      (r) => r.observations,
    ),
    run(
      "cex_liquidity",
      "Exchange liquidity (BTC, ETH, SOL)",
      async () =>
        Promise.all(
          ["bitcoin", "ethereum", "solana"].map((id) => getCexLiquidity(id)),
        ),
      (r) => r.flatMap((x) => x.observations),
    ),
  ]);
  const seen = new Set<string>();
  const observations = results
    .flatMap((r) => r.obs)
    .filter((o) => (seen.has(o.id) ? false : (seen.add(o.id), true)))
    .map((o) => {
      // Stable "first detected" timestamp while the condition persists.
      const fs = firstSeen.get(o.id) ?? o.detectedAt;
      firstSeen.set(o.id, fs);
      return { ...o, detectedAt: fs };
    })
    .sort(
      (a, b) =>
        SEV_RANK[b.severity] - SEV_RANK[a.severity] ||
        b.confidence.score - a.confidence.score,
    );
  // Forget conditions that no longer hold.
  for (const id of [...firstSeen.keys()])
    if (!seen.has(id)) firstSeen.delete(id);
  return {
    observations,
    modules: results.map((r) => ({
      id: r.id,
      label: r.label,
      ok: r.ok,
      count: r.obs.length,
      error: r.ok ? undefined : r.error,
    })),
    generatedAt: new Date().toISOString(),
  };
}

export async function getIntelligenceFeed(force = false): Promise<FeedResult> {
  if (!force && g.__tidalFeed && Date.now() - g.__tidalFeed.at < TTL_MS)
    return g.__tidalFeed.value;
  if (g.__tidalFeedInflight) return g.__tidalFeedInflight;
  g.__tidalFeedInflight = build()
    .then((value) => {
      g.__tidalFeed = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      g.__tidalFeedInflight = undefined;
    });
  return g.__tidalFeedInflight;
}
