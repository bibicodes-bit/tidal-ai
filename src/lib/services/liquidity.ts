import "server-only";
import {
  getCoinTickers,
  poolsMulti,
  topPools,
  trendingPools,
} from "../coingecko/endpoints";
import type { CoinTicker } from "../coingecko/schemas";
import {
  detectPoolStress,
  fmt,
  normalisePool,
  poolHealth,
  poolMetrics,
  cpmmPriceImpactPct,
  type IncludedToken,
  type PoolRow,
} from "../analytics/onchain";
import { scoreConfidence } from "../analytics/confidence";
import { crossMarketSpread, isNum, median, pctChange } from "../analytics/math";
import { getRules, RULE_DESCRIPTIONS } from "../analytics/rules";
import { derivedMetric, type Observation, type Source } from "../provenance";
import { getStore } from "../store";

const metaSrc = (
  m: { endpoint: string; params: Record<string, string>; retrievedAt: string },
  extra: Partial<Source> = {},
): Source => ({
  endpoint: m.endpoint,
  params: m.params,
  retrievedAt: m.retrievedAt,
  ...extra,
});

const USD_QUOTES = new Set(["USD", "USDT", "USDC", "FDUSD"]);

export interface VenueLiquidity {
  exchange: string;
  exchangeId: string;
  pair: string;
  lastUsd: number | null;
  volumeUsd: number | null;
  spreadPct: number | null;
  depthUp2PctUsd: number | null;
  depthDown2PctUsd: number | null;
  trustScore: string | null;
  isStale: boolean;
  isAnomaly: boolean;
  lastTradedAt: string | null;
}

/**
 * Centralised-exchange liquidity for a coin, from /coins/{id}/tickers?depth=true.
 * cost_to_move_up/down_usd = USD needed to move the order book ±2% — this IS
 * an order-book depth measure (unlike DEX pool reserves).
 */
export async function getCexLiquidity(coinId: string) {
  const rules = getRules();
  const res = await getCoinTickers(coinId);
  const src = metaSrc(res.meta, { assetId: coinId });
  const venues: VenueLiquidity[] = res.data.tickers
    .filter(
      (t: CoinTicker) =>
        USD_QUOTES.has(t.target.toUpperCase()) && !t.is_stale && !t.is_anomaly,
    )
    .slice(0, 25)
    .map((t) => ({
      exchange: t.market.name,
      exchangeId: t.market.identifier,
      pair: `${t.base}/${t.target}`,
      lastUsd: t.converted_last?.usd ?? null,
      volumeUsd: t.converted_volume?.usd ?? null,
      spreadPct: t.bid_ask_spread_percentage ?? null,
      depthUp2PctUsd: t.cost_to_move_up_usd ?? null,
      depthDown2PctUsd: t.cost_to_move_down_usd ?? null,
      trustScore: t.trust_score ?? null,
      isStale: Boolean(t.is_stale),
      isAnomaly: Boolean(t.is_anomaly),
      lastTradedAt: t.last_traded_at ?? null,
    }));

  const top = venues.slice(0, 10);
  const dispersion = crossMarketSpread(top.map((v) => v.lastUsd as number));
  const totalDepthUp = venues.reduce((s, v) => s + (v.depthUp2PctUsd ?? 0), 0);
  const totalDepthDown = venues.reduce(
    (s, v) => s + (v.depthDown2PctUsd ?? 0),
    0,
  );
  const metrics = [
    derivedMetric(
      "depth_up_total",
      "Order-book depth +2% (top USD venues)",
      totalDepthUp || null,
      "usd",
      [src],
      "Σ cost_to_move_up_usd across USD-quoted, non-stale tickers (top 25 by volume).",
    ),
    derivedMetric(
      "depth_down_total",
      "Order-book depth −2% (top USD venues)",
      totalDepthDown || null,
      "usd",
      [src],
      "Σ cost_to_move_down_usd across the same tickers.",
    ),
    derivedMetric(
      "median_spread",
      "Median bid-ask spread",
      median(venues.map((v) => v.spreadPct as number)),
      "pct",
      [src],
      "Median bid_ask_spread_percentage across the same tickers.",
    ),
    derivedMetric(
      "cross_dispersion",
      "Cross-venue price dispersion",
      dispersion?.spreadPct ?? null,
      "pct",
      [src],
      "(max − min) ÷ min of converted_last.usd across the top-10 USD-quoted venues by volume.",
    ),
    derivedMetric(
      "depth_imbalance",
      "Depth imbalance (+2% vs −2%)",
      totalDepthDown ? totalDepthUp / totalDepthDown : null,
      "ratio",
      [src],
      "Σ depth +2% ÷ Σ depth −2%. Above 1: more resting sell-side liquidity within 2% than buy-side.",
    ),
  ];

  const observations: Observation[] = [];
  const now = new Date().toISOString();
  for (const v of top.slice(0, 6)) {
    if (isNum(v.spreadPct) && v.spreadPct >= rules.spotSpreadWidePct) {
      observations.push({
        id: `liquidity.spot_spread_wide:${coinId}:${v.exchangeId}`,
        ruleId: "liquidity.spot_spread_wide",
        title: `Wide spread on ${v.exchange} ${v.pair}`,
        asset: v.pair,
        assetRef: { kind: "coin", id: coinId },
        category: "liquidity",
        severity: v.spreadPct >= rules.spotSpreadWidePct * 3 ? "medium" : "low",
        detectedAt: now,
        confidence: scoreConfidence({
          completeness: 1,
          sources: 1,
          margin: v.spreadPct / rules.spotSpreadWidePct,
        }),
        detectionLogic: RULE_DESCRIPTIONS["liquidity.spot_spread_wide"](rules),
        metrics: [
          derivedMetric(
            "spread",
            "Bid-ask spread",
            v.spreadPct,
            "pct",
            [{ ...src, params: { ...src.params, exchange: v.exchangeId } }],
            "bid_ask_spread_percentage reported for this ticker.",
          ),
        ],
        explanation: `The bid-ask spread for ${v.pair} on ${v.exchange} is ${v.spreadPct.toFixed(3)}%. A wider spread means immediate buy and sell prices are further apart, raising the cost of entering and exiting.`,
        monitorNext: [
          "Whether the spread narrows as activity changes",
          "Depth within ±2% on the same venue",
        ],
        dataSources: ["CoinGecko /coins/{id}/tickers"],
      });
    }
  }
  if (dispersion && dispersion.spreadPct >= rules.crossMarketSpreadPct) {
    observations.push({
      id: `liquidity.cross_market_dispersion:${coinId}`,
      ruleId: "liquidity.cross_market_dispersion",
      title: `Prices differ ${dispersion.spreadPct.toFixed(2)}% across venues`,
      asset: coinId,
      assetRef: { kind: "coin", id: coinId },
      category: "liquidity",
      severity:
        dispersion.spreadPct >= rules.crossMarketSpreadPct * 3
          ? "medium"
          : "low",
      detectedAt: now,
      confidence: scoreConfidence({
        completeness: 1,
        sources: top.length,
        margin: dispersion.spreadPct / rules.crossMarketSpreadPct,
        notes: ["Ticker timestamps differ slightly between venues"],
      }),
      detectionLogic:
        RULE_DESCRIPTIONS["liquidity.cross_market_dispersion"](rules),
      metrics: metrics.filter((m) => m.key === "cross_dispersion"),
      explanation: `Last-trade prices across the top USD-quoted venues range from $${dispersion.min} to $${dispersion.max}. Price differences between venues usually close quickly through arbitrage; persistent gaps can indicate fragmented liquidity or venue-specific frictions (withdrawals, quote currency).`,
      monitorNext: [
        "Whether the gap persists",
        "Which venue is the outlier and its volume",
      ],
      dataSources: ["CoinGecko /coins/{id}/tickers"],
    });
  }
  return { coinId, venues, metrics, observations, source: src };
}

/** Liquidity Stress Monitor over Solana trending + top pools, plus reserve-change detection from TIDAL snapshots. */
export async function getLiquidityStressMonitor() {
  const rules = getRules();
  const [trend, top] = await Promise.all([
    trendingPools("solana", "24h"),
    topPools("solana"),
  ]);
  const all = new Map<string, PoolRow>();
  for (const r of [trend, top]) {
    for (const p of r.data.data) {
      const row = normalisePool(p, (r.data.included ?? []) as IncludedToken[]);
      all.set(row.id, row);
    }
  }
  const rows = [...all.values()];
  const tSrc = metaSrc(trend.meta, { network: "solana" });
  const observations = detectPoolStress(rows, tSrc, rules);

  // Reserve changes vs TIDAL's own earlier snapshots (CoinGecko has no reserve history field).
  const store = getStore();
  const reserveChanges: {
    row: PoolRow;
    prev: number;
    prevAt: string;
    changePct: number;
  }[] = [];
  for (const row of rows.slice(0, 40)) {
    const snaps = await store
      .listSnapshots("pool_reserve", row.id, 100)
      .catch(() => []);
    const dayAgo = Date.now() - 24 * 3600_000;
    const ref =
      snaps.find((s) => Date.parse(s.capturedAt) >= dayAgo) ?? snaps[0];
    const prev = ref
      ? (ref.data as { reserveUsd?: number }).reserveUsd
      : undefined;
    const ch = pctChange(prev ?? null, row.reserveUsd);
    if (ref && isNum(prev) && isNum(ch))
      reserveChanges.push({ row, prev, prevAt: ref.capturedAt, changePct: ch });
  }
  for (const rc of reserveChanges.filter((r) => r.changePct <= -25)) {
    const volUp =
      isNum(rc.row.volume.h1) &&
      isNum(rc.row.volume.h24) &&
      rc.row.volume.h1 * 24 > rc.row.volume.h24 * 1.5;
    observations.push({
      id: `liquidity.reserve_decline:${rc.row.id}`,
      ruleId: "liquidity.reserve_decline",
      title: `${rc.row.baseSymbol ?? rc.row.name}: pool reserves down ${Math.abs(rc.changePct).toFixed(0)}%${volUp ? " while trading accelerates" : ""}`,
      asset: rc.row.name,
      assetRef: { kind: "pool", id: rc.row.address, network: rc.row.network },
      category: "liquidity",
      severity: rc.changePct <= -50 || volUp ? "high" : "medium",
      detectedAt: new Date().toISOString(),
      confidence: scoreConfidence({
        completeness: 1,
        sources: 1,
        margin: Math.abs(rc.changePct) / 25,
        notes: [`Compared with TIDAL snapshot from ${rc.prevAt}`],
      }),
      detectionLogic:
        "Pool reserve_in_usd fell ≥ 25% versus TIDAL's earliest snapshot within the last 24h. Reserve USD value also falls when the pooled token's price falls, so check price change alongside.",
      metrics: [
        derivedMetric(
          "reserve_change",
          "Reserve change vs snapshot",
          rc.changePct,
          "pct",
          [tSrc, { endpoint: "TIDAL snapshot store", retrievedAt: rc.prevAt }],
          "(current reserve_in_usd − snapshot reserve) ÷ snapshot reserve.",
        ),
        ...poolMetrics(rc.row, tSrc).filter((m) =>
          ["reserve", "price_change_24h", "volume_24h"].includes(m.key),
        ),
      ],
      explanation: `Reserves in ${rc.row.name} fell from $${fmt(rc.prev)} to $${fmt(rc.row.reserveUsd)}. ${volUp ? "Hourly volume is running above its 24h average at the same time, so trades are hitting a thinner pool. " : ""}Part of a USD reserve decline can come from the token's own price falling rather than liquidity being withdrawn.`,
      monitorNext: [
        "Whether reserves stabilise",
        "Price impact for typical trade sizes",
        "Whether liquidity migrates to another pool",
      ],
      dataSources: [
        "CoinGecko /onchain/networks/solana/trending_pools",
        "TIDAL snapshot store",
      ],
    });
  }
  // record snapshot (≤ every 15 minutes)
  const last = await store.lastSnapshotAt("pool_reserve").catch(() => null);
  if (!last || Date.now() - Date.parse(last) > 15 * 60_000) {
    void store
      .saveSnapshots(
        rows
          .slice(0, 40)
          .map((r) => ({
            kind: "pool_reserve",
            ref: r.id,
            data: {
              reserveUsd: r.reserveUsd,
              volume24h: r.volume.h24,
              price: r.priceUsd,
            },
          })),
      )
      .catch(() => undefined);
  }

  return {
    pools: rows
      .sort((a, b) => (b.volumeToReserve ?? 0) - (a.volumeToReserve ?? 0))
      .map((r) => ({
        ...r,
        health: poolHealth(r),
        impact10k: cpmmPriceImpactPct(10_000, r.reserveUsd),
      })),
    observations,
    reserveHistoryAvailable: reserveChanges.length > 0,
    source: tSrc,
    retrievedAt: trend.meta.retrievedAt,
  };
}

/** Compare specific pools side by side. */
export async function comparePools(network: string, addresses: string[]) {
  const res = await poolsMulti(network, addresses.slice(0, 10));
  const src = metaSrc(res.meta, { network });
  const rows = res.data.data.map((p) =>
    normalisePool(p, (res.data.included ?? []) as IncludedToken[]),
  );
  return {
    pools: rows.map((r) => ({
      ...r,
      health: poolHealth(r),
      impact: {
        k1: cpmmPriceImpactPct(1_000, r.reserveUsd),
        k10: cpmmPriceImpactPct(10_000, r.reserveUsd),
        k100: cpmmPriceImpactPct(100_000, r.reserveUsd),
      },
      metrics: poolMetrics(r, src),
    })),
    source: src,
  };
}
