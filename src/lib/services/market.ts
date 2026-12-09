import "server-only";
import {
  getCategories,
  getGlobal,
  getMarkets,
  getTrending,
} from "../coingecko/endpoints";
import type { MarketCoin } from "../coingecko/schemas";
import { scoreConfidence } from "../analytics/confidence";
import { isNum, ratio, topNShare } from "../analytics/math";
import {
  getRules,
  RULE_DESCRIPTIONS,
  type RuleThresholds,
} from "../analytics/rules";
import {
  derivedMetric,
  rawMetric,
  type Metric,
  type Observation,
  type Source,
} from "../provenance";

export interface AssetCard {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  price: number | null;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  marketCap: number | null;
  volume24h: number | null;
  high24h: number | null;
  low24h: number | null;
  lastUpdated: string | null;
}

export function toAssetCard(c: MarketCoin): AssetCard {
  return {
    id: c.id,
    symbol: c.symbol.toUpperCase(),
    name: c.name,
    image: c.image ?? null,
    price: c.current_price ?? null,
    change1h: c.price_change_percentage_1h_in_currency ?? null,
    change24h:
      c.price_change_percentage_24h_in_currency ??
      c.price_change_percentage_24h ??
      null,
    change7d: c.price_change_percentage_7d_in_currency ?? null,
    change30d: c.price_change_percentage_30d_in_currency ?? null,
    marketCap: c.market_cap ?? null,
    volume24h: c.total_volume ?? null,
    high24h: c.high_24h ?? null,
    low24h: c.low_24h ?? null,
    lastUpdated: c.last_updated ?? null,
  };
}

export async function getMarketOverview() {
  const [global, majors, trending, categories] = await Promise.all([
    getGlobal(),
    getMarkets({ ids: ["bitcoin", "ethereum", "solana"], perPage: 3 }),
    getTrending(),
    getCategories("market_cap_change_24h_desc"),
  ]);
  const g = global.data.data;
  const src = (
    m: {
      endpoint: string;
      params: Record<string, string>;
      retrievedAt: string;
    },
    period?: string,
  ): Source => ({
    endpoint: m.endpoint,
    params: m.params,
    retrievedAt: m.retrievedAt,
    period,
  });
  const gs = src(global.meta, "snapshot");
  const rules = getRules();
  const marketChange = g.market_cap_change_percentage_24h_usd ?? null;

  const metrics: Metric[] = [
    rawMetric(
      "total_mcap",
      "Total crypto market cap",
      g.total_market_cap.usd,
      "usd",
      gs,
    ),
    rawMetric("mcap_change_24h", "Market cap change 24h", marketChange, "pct", {
      ...gs,
      period: "24h",
    }),
    rawMetric(
      "total_volume",
      "Global 24h trading volume",
      g.total_volume.usd,
      "usd",
      { ...gs, period: "24h" },
    ),
    rawMetric(
      "btc_dominance",
      "BTC dominance",
      g.market_cap_percentage.btc,
      "pct",
      gs,
    ),
    rawMetric(
      "eth_dominance",
      "ETH dominance",
      g.market_cap_percentage.eth,
      "pct",
      gs,
    ),
    derivedMetric(
      "volume_to_mcap",
      "Volume / market cap",
      ratio(g.total_volume.usd, g.total_market_cap.usd),
      "ratio",
      [gs],
      "Global 24h volume ÷ total market capitalisation.",
    ),
  ];
  const fg = (g as Record<string, unknown>).fear_and_greed_index as
    { value?: number; sentiment?: string } | undefined;

  const order = ["bitcoin", "ethereum", "solana"];
  const majorCards = majors.data
    .map(toAssetCard)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  const trendingCoins = trending.data.coins.slice(0, 10).map(({ item }) => ({
    id: item.id,
    name: item.name,
    symbol: item.symbol.toUpperCase(),
    rank: item.market_cap_rank ?? null,
    thumb: item.small ?? item.thumb ?? null,
    price: item.data?.price ?? null,
    change24h: item.data?.price_change_percentage_24h?.usd ?? null,
    marketCap: item.data?.market_cap ?? null,
    volume: item.data?.total_volume ?? null,
  }));

  const eligible = categories.data.filter(
    (c) =>
      isNum(c.market_cap) &&
      c.market_cap! >= rules.sectorMinMcapUsd &&
      isNum(c.market_cap_change_24h),
  );
  const leading = eligible.slice(0, 8).map((c) => ({
    id: c.id,
    name: c.name,
    marketCap: c.market_cap ?? null,
    change24h: c.market_cap_change_24h ?? null,
    volume24h: c.volume_24h ?? null,
    relativeToMarket:
      isNum(c.market_cap_change_24h) && isNum(marketChange)
        ? c.market_cap_change_24h - marketChange
        : null,
  }));
  const lagging = [...eligible]
    .reverse()
    .slice(0, 5)
    .map((c) => ({
      id: c.id,
      name: c.name,
      marketCap: c.market_cap ?? null,
      change24h: c.market_cap_change_24h ?? null,
      volume24h: c.volume_24h ?? null,
      relativeToMarket:
        isNum(c.market_cap_change_24h) && isNum(marketChange)
          ? c.market_cap_change_24h - marketChange
          : null,
    }));

  return {
    metrics,
    fearGreed:
      fg && isNum(fg.value)
        ? { value: fg.value, sentiment: fg.sentiment ?? null, source: gs }
        : null,
    dominance: Object.entries(g.market_cap_percentage)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k, v]) => ({ symbol: k.toUpperCase(), pct: v })),
    majors: majorCards,
    majorsSource: src(majors.meta),
    trending: trendingCoins,
    trendingSource: src(trending.meta),
    leadingCategories: leading,
    laggingCategories: lagging,
    categoriesSource: src(categories.meta, "24h"),
    marketChange24h: marketChange,
    retrievedAt: global.meta.retrievedAt,
  };
}

/** Sector out/under-performance vs total market. */
export async function detectSectorMoves(
  rules: RuleThresholds = getRules(),
  now = new Date(),
): Promise<Observation[]> {
  const [global, cats] = await Promise.all([
    getGlobal(),
    getCategories("market_cap_desc"),
  ]);
  const market = global.data.data.market_cap_change_percentage_24h_usd ?? null;
  if (!isNum(market)) return [];
  const gs: Source = {
    endpoint: global.meta.endpoint,
    retrievedAt: global.meta.retrievedAt,
    period: "24h",
  };
  const cs: Source = {
    endpoint: cats.meta.endpoint,
    params: cats.meta.params,
    retrievedAt: cats.meta.retrievedAt,
    period: "24h",
  };
  const out: Observation[] = [];
  const eligible = cats.data.filter(
    (c) =>
      isNum(c.market_cap) &&
      c.market_cap! >= rules.sectorMinMcapUsd &&
      isNum(c.market_cap_change_24h),
  );
  const scored = eligible
    .map((c) => ({ c, rel: c.market_cap_change_24h! - market }))
    .filter((x) => Math.abs(x.rel) >= rules.sectorRelativePp)
    .sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel))
    .slice(0, 6);
  for (const { c, rel } of scored) {
    const up = rel > 0;
    const ruleId = up ? "sector.outperformance" : "sector.underperformance";
    out.push({
      id: `${ruleId}:${c.id}`,
      ruleId,
      title: `${c.name} ${up ? "outperforming" : "underperforming"} the market by ${Math.abs(rel).toFixed(1)} pp`,
      asset: c.name,
      assetRef: { kind: "category", id: c.id },
      category: "sector",
      severity: Math.abs(rel) >= rules.sectorRelativePp * 2 ? "medium" : "low",
      detectedAt: now.toISOString(),
      confidence: scoreConfidence({
        completeness: 1,
        sources: c.top_3_coins_id?.length ?? undefined,
        margin: Math.abs(rel) / rules.sectorRelativePp,
        notes: [
          "Category market caps are dominated by their largest members; check whether one coin drives the move",
        ],
      }),
      detectionLogic: RULE_DESCRIPTIONS[ruleId](rules),
      metrics: [
        rawMetric(
          "category_change",
          `${c.name} market cap Δ24h`,
          c.market_cap_change_24h,
          "pct",
          { ...cs, assetId: c.id },
        ),
        rawMetric("market_change", "Total market cap Δ24h", market, "pct", gs),
        derivedMetric(
          "relative",
          "Relative performance",
          rel,
          "pct",
          [cs, gs],
          "Category market_cap_change_24h − global market_cap_change_percentage_24h_usd (percentage points).",
        ),
        rawMetric("category_mcap", "Category market cap", c.market_cap, "usd", {
          ...cs,
          assetId: c.id,
          period: "snapshot",
        }),
        rawMetric(
          "category_volume",
          "Category 24h volume",
          c.volume_24h,
          "usd",
          { ...cs, assetId: c.id },
        ),
      ],
      explanation: `The ${c.name} category's combined market cap changed ${c.market_cap_change_24h! >= 0 ? "+" : ""}${c.market_cap_change_24h!.toFixed(2)}% in 24h versus ${market >= 0 ? "+" : ""}${market.toFixed(2)}% for the whole crypto market. ${
        up
          ? "Capital or price appreciation is concentrated in this sector relative to the broader market."
          : "This sector is lagging the broader market."
      } Largest members: ${(c.top_3_coins_id ?? []).join(", ") || "not reported"}.`,
      monitorNext: [
        "Whether the move is broad-based or driven by one or two large members",
        "Category trading volume versus its recent average",
        "Whether the relative move persists over 7 days",
      ],
      dataSources: ["CoinGecko /coins/categories", "CoinGecko /global"],
    });
  }
  return out;
}

/** Unusual turnover (volume/market cap) among the top 250 coins. */
export async function detectUnusualActivity(
  rules: RuleThresholds = getRules(),
  now = new Date(),
): Promise<Observation[]> {
  const res = await getMarkets({ perPage: 250, priceChange: "24h" });
  const src: Source = {
    endpoint: res.meta.endpoint,
    params: res.meta.params,
    retrievedAt: res.meta.retrievedAt,
    period: "24h",
  };
  const stable =
    /usd|tether|dai|stable|usde|fdusd|pyusd|eur|gold|wrapped|staked|bridged/i;
  const turnovers = res.data
    .filter((c) => !stable.test(c.id) && !stable.test(c.name))
    .map((c) => ({ c, t: ratio(c.total_volume, c.market_cap) }))
    .filter((x): x is { c: MarketCoin; t: number } => isNum(x.t));
  const all = turnovers.map((x) => x.t);
  return turnovers
    .filter(
      (x) =>
        x.t >= rules.turnoverUnusual && (x.c.market_cap ?? 0) >= 100_000_000,
    )
    .sort((a, b) => b.t - a.t)
    .slice(0, 5)
    .map(({ c, t }) => {
      const s = { ...src, assetId: c.id };
      const medianT = [...all].sort((a, b) => a - b)[
        Math.floor(all.length / 2)
      ];
      return {
        id: `market.unusual_turnover:${c.id}`,
        ruleId: "market.unusual_turnover",
        title: `Unusually heavy trading in ${c.symbol.toUpperCase()}`,
        asset: `${c.name} (${c.symbol.toUpperCase()})`,
        assetRef: { kind: "coin" as const, id: c.id },
        category: "market" as const,
        severity: (t >= rules.turnoverUnusual * 3
          ? "high"
          : "medium") as Observation["severity"],
        detectedAt: now.toISOString(),
        confidence: scoreConfidence({
          completeness: 1,
          margin: t / rules.turnoverUnusual,
          notes: [
            "Reported volume aggregates many venues and can include wash trading on some venues",
          ],
        }),
        detectionLogic: RULE_DESCRIPTIONS["market.unusual_turnover"](rules),
        metrics: [
          rawMetric("volume_24h", "24h volume", c.total_volume, "usd", s),
          rawMetric("market_cap", "Market cap", c.market_cap, "usd", {
            ...s,
            period: "snapshot",
          }),
          derivedMetric(
            "turnover",
            "Volume / market cap",
            t,
            "ratio",
            [s],
            "total_volume ÷ market_cap.",
          ),
          derivedMetric(
            "median_turnover",
            "Median turnover (top 250 ex-stables)",
            medianT ?? null,
            "ratio",
            [src],
            "Median of volume/market cap across the top-250 coins excluding stablecoins and wrapped assets.",
          ),
          rawMetric(
            "price_change_24h",
            "Price change 24h",
            c.price_change_percentage_24h,
            "pct",
            s,
          ),
        ],
        explanation: `${c.name} traded ${(t * 100).toFixed(0)}% of its market capitalisation in 24h, against a median of ${((medianT ?? 0) * 100).toFixed(1)}% for comparable coins. Turnover this high indicates unusually intense trading interest; on its own it does not indicate direction.`,
        monitorNext: [
          "Whether volume stays elevated or fades",
          "Which venues contribute the most volume (exchange concentration)",
          "Derivatives open interest for the same asset, if listed",
        ],
        dataSources: ["CoinGecko /coins/markets"],
      };
    });
}

/** Market concentration of a list of market caps (top-N share). */
export function concentration(mcaps: number[]) {
  return {
    top1: topNShare(mcaps, 1),
    top3: topNShare(mcaps, 3),
    top5: topNShare(mcaps, 5),
  };
}
