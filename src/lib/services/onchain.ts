import "server-only";
import {
  holdersChart,
  megafilter,
  onchainSearchPools,
  onchainToken,
  tokenInfo,
  tokenPools,
  topHolders,
  trendingPools,
  type MegafilterParams,
} from "../coingecko/endpoints";
import { CoinGeckoError } from "../coingecko/client";
import {
  detectNewPools,
  detectPoolStress,
  fmt,
  normalisePool,
  poolHealth,
  poolMetrics,
  type IncludedToken,
  type PoolRow,
} from "../analytics/onchain";
import { assessTokenRisk } from "../analytics/token-risk";
import { isNum, ratio, topNShare } from "../analytics/math";
import { getRules } from "../analytics/rules";
import {
  derivedMetric,
  rawMetric,
  type Metric,
  type Source,
} from "../provenance";

const metaSrc = (
  m: { endpoint: string; params: Record<string, string>; retrievedAt: string },
  extra: Partial<Source> = {},
): Source => ({
  endpoint: m.endpoint,
  params: m.params,
  retrievedAt: m.retrievedAt,
  ...extra,
});

const n = (v: unknown) =>
  v === null || v === undefined || v === ""
    ? null
    : Number.isFinite(Number(v))
      ? Number(v)
      : null;

/** Network ids TIDAL accepts anywhere a network is supplied. */
export const NETWORK_IDS = [
  "solana",
  "eth",
  "base",
  "bsc",
  "arbitrum",
] as const;

export const SUPPORTED_NETWORKS = [
  { id: "solana", label: "Solana" },
  { id: "eth", label: "Ethereum" },
  { id: "base", label: "Base" },
  { id: "bsc", label: "BNB Chain" },
  { id: "arbitrum", label: "Arbitrum" },
] as const;

/** Basic validation of a Solana base58 address (32–44 chars, base58 alphabet). */
export function isSolanaAddress(s: string) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}
export function isEvmAddress(s: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(s);
}

export async function discoverPools(params: MegafilterParams) {
  const res = await megafilter({
    networks: "solana",
    sort: "h24_volume_usd_desc",
    ...params,
  });
  const included = (res.data.included ?? []) as IncludedToken[];
  const rows = res.data.data.map((p) => normalisePool(p, included));
  return { pools: rows, source: metaSrc(res.meta), page: params.page ?? 1 };
}

export async function getSolanaPoolSignals() {
  const rules = getRules();
  // New pools: megafilter (≤ 24h old, ≥ min reserves) is more useful than /new_pools, which returns pools only minutes old.
  const [fresh, trending] = await Promise.all([
    megafilter({
      networks: "solana",
      pool_created_hour_max: rules.newPoolMaxAgeHours,
      reserve_in_usd_min: rules.newPoolMinReserveUsd,
      sort: "pool_created_at_desc",
    }),
    trendingPools("solana", "24h"),
  ]);
  const fr = fresh.data.data.map((p) =>
    normalisePool(p, (fresh.data.included ?? []) as IncludedToken[]),
  );
  const tr = trending.data.data.map((p) =>
    normalisePool(p, (trending.data.included ?? []) as IncludedToken[]),
  );
  return {
    newPools: fr,
    trendingPools: tr,
    observations: [
      ...detectNewPools(fr, metaSrc(fresh.meta, { network: "solana" }), rules),
      ...detectPoolStress(
        tr,
        metaSrc(trending.meta, { network: "solana" }),
        rules,
      ),
    ],
    sources: {
      newPools: metaSrc(fresh.meta),
      trending: metaSrc(trending.meta),
    },
  };
}

export async function searchOnchain(query: string, network?: string) {
  const res = await onchainSearchPools(query, network);
  const rows = res.data.data.map((p) =>
    normalisePool(p, (res.data.included ?? []) as IncludedToken[]),
  );
  return { pools: rows, source: metaSrc(res.meta) };
}

/**
 * Token Investigation Report. Every section either contains sourced data
 * or an explicit "unavailable" reason. No values are inferred.
 */
export async function buildTokenReport(network: string, address: string) {
  // The token endpoint is required (throws NOT_FOUND for unknown tokens);
  // every other section is optional and degrades to an "unavailable" note.
  const [token, info, pools, holders, chart] = await Promise.all([
    onchainToken(network, address),
    tokenInfo(network, address).catch((e) => e as Error),
    tokenPools(network, address).catch((e) => e as Error),
    topHolders(network, address).catch((e) => e as Error),
    holdersChart(network, address).catch((e) => e as Error),
  ]);
  const ta = token.data.data.attributes;
  const tSrc = metaSrc(token.meta, { network, address });
  const unavailable: string[] = [];
  const reasonOf = (e: unknown) =>
    e instanceof CoinGeckoError ? e.publicMessage : "Request failed";

  // --- Token information
  const infoOk = !(info instanceof Error) ? info : null;
  if (!infoOk)
    unavailable.push(`Token metadata & security fields: ${reasonOf(info)}`);
  const ia = infoOk?.data.data.attributes;
  const iSrc = infoOk ? metaSrc(infoOk.meta, { network, address }) : null;

  // --- Pools
  const poolsOk = !(pools instanceof Error) ? pools : null;
  if (!poolsOk) unavailable.push(`Liquidity pools: ${reasonOf(pools)}`);
  const pSrc = poolsOk ? metaSrc(poolsOk.meta, { network, address }) : null;
  const poolRows: PoolRow[] = poolsOk
    ? poolsOk.data.data.map((p) =>
        normalisePool(p, (poolsOk.data.included ?? []) as IncludedToken[]),
      )
    : [];
  const totalReserve = n(ta.total_reserve_in_usd);
  const vol24 = n(ta.volume_usd?.h24);
  const oldestPool = poolRows.reduce<number | null>(
    (m, p) =>
      isNum(p.ageHours)
        ? m === null
          ? p.ageHours
          : Math.max(m, p.ageHours)
        : m,
    null,
  );
  const tx24 = poolRows.reduce(
    (acc, p) => ({
      buys: acc.buys + (p.tx24h.buys ?? 0),
      sells: acc.sells + (p.tx24h.sells ?? 0),
    }),
    { buys: 0, sells: 0 },
  );
  const poolReserves = poolRows.map((p) => p.reserveUsd ?? 0);

  // --- Holders
  const holdersOk = !(holders instanceof Error) ? holders : null;
  if (!holdersOk) unavailable.push(`Top holders: ${reasonOf(holders)}`);
  const hSrc = holdersOk ? metaSrc(holdersOk.meta, { network, address }) : null;
  const holderList = holdersOk?.data.data.attributes.holders ?? [];
  const top10FromList = holderList.length
    ? holderList.slice(0, 10).reduce((s, h) => s + (n(h.percentage) ?? 0), 0)
    : null;
  const dist = ia?.holders?.distribution_percentage ?? null;
  const top10Reported = dist ? n(dist.top_10) : null;
  const top10 = top10Reported ?? top10FromList;
  const holderCount = n(ia?.holders?.count);
  const chartOk = !(chart instanceof Error) ? chart : null;
  const holderSeries =
    chartOk?.data.data.attributes.token_holders_list.map(([t, c]) => ({
      t,
      holders: Number(c),
    })) ?? [];
  const holderGrowth =
    holderSeries.length >= 2
      ? ratio(
          holderSeries[holderSeries.length - 1].holders -
            holderSeries[0].holders,
          holderSeries[0].holders,
        )
      : null;

  // --- Metrics
  const market: Metric[] = [
    rawMetric("price", "Price (USD)", ta.price_usd, "price", {
      ...tSrc,
      period: "snapshot",
    }),
    rawMetric("fdv", "Fully diluted valuation", ta.fdv_usd, "usd", {
      ...tSrc,
      period: "snapshot",
    }),
    rawMetric(
      "market_cap",
      "Market cap",
      ta.market_cap_usd,
      "usd",
      { ...tSrc, period: "snapshot" },
      "Reported by CoinGecko (null when circulating supply is not verified)",
    ),
    rawMetric("volume_24h", "Trading volume 24h", ta.volume_usd?.h24, "usd", {
      ...tSrc,
      period: "24h",
    }),
    rawMetric(
      "liquidity",
      "Total pool reserves",
      ta.total_reserve_in_usd,
      "usd",
      { ...tSrc, period: "snapshot" },
    ),
    derivedMetric(
      "oldest_pool_age",
      "Oldest pool age",
      oldestPool,
      "hours",
      pSrc ? [pSrc] : [tSrc],
      "Max age across the token's listed pools (now − pool_created_at).",
    ),
    derivedMetric(
      "tx_24h",
      "Transactions 24h (top pools)",
      poolRows.length ? tx24.buys + tx24.sells : null,
      "count",
      pSrc ? [pSrc] : [tSrc],
      "Σ(buys + sells) over the token's top pools returned by CoinGecko (up to 20).",
    ),
    derivedMetric(
      "buys_24h",
      "Buys 24h (top pools)",
      poolRows.length ? tx24.buys : null,
      "count",
      pSrc ? [pSrc] : [tSrc],
      "Σ buys over top pools.",
    ),
    derivedMetric(
      "sells_24h",
      "Sells 24h (top pools)",
      poolRows.length ? tx24.sells : null,
      "count",
      pSrc ? [pSrc] : [tSrc],
      "Σ sells over top pools.",
    ),
  ];
  const liquidity: Metric[] = [
    derivedMetric(
      "vol_to_liq",
      "Volume / liquidity (24h)",
      ratio(vol24, totalReserve),
      "ratio",
      [tSrc],
      "Token 24h volume_usd ÷ total_reserve_in_usd across pools.",
    ),
    derivedMetric(
      "fdv_to_liq",
      "FDV / liquidity",
      ratio(n(ta.fdv_usd), totalReserve),
      "ratio",
      [tSrc],
      "fdv_usd ÷ total_reserve_in_usd.",
    ),
    derivedMetric(
      "top_pool_share",
      "Largest pool's share of liquidity",
      topNShare(poolReserves, 1),
      "pct",
      pSrc ? [pSrc] : [tSrc],
      "Largest pool reserve ÷ Σ reserves across listed pools.",
    ),
  ];
  const ownership: Metric[] = [
    rawMetric(
      "holder_count",
      "Holder count",
      ia?.holders?.count ?? null,
      "count",
      iSrc ?? tSrc,
    ),
    derivedMetric(
      "top10",
      "Top-10 holder share",
      top10,
      "pct",
      [...(iSrc ? [iSrc] : []), ...(hSrc ? [hSrc] : [])],
      top10Reported !== null
        ? "distribution_percentage.top_10 reported by CoinGecko /info."
        : "Σ percentage of the 10 largest holders from /top_holders.",
    ),
    rawMetric(
      "dist_11_20",
      "Holders ranked 11–20 share",
      dist?.["11_20"] ?? null,
      "pct",
      iSrc ?? tSrc,
    ),
    rawMetric(
      "dist_21_40",
      "Holders ranked 21–40 share",
      dist?.["21_40"] ?? null,
      "pct",
      iSrc ?? tSrc,
    ),
    rawMetric(
      "dist_rest",
      "All other holders share",
      dist?.rest ?? null,
      "pct",
      iSrc ?? tSrc,
    ),
    derivedMetric(
      "holder_growth",
      "Holder growth (chart window)",
      holderGrowth === null ? null : holderGrowth * 100,
      "pct",
      chartOk
        ? [metaSrc(chartOk.meta, { network, address, period: "30d" })]
        : [],
      "(last − first) ÷ first of the holder-count series from /holders_chart?days=30.",
      undefined,
      chartOk ? undefined : "Holder history not available",
    ),
  ];

  const hasSocials = ia
    ? Boolean(
        (ia.websites?.length ?? 0) > 0 ||
        ia.twitter_handle ||
        ia.telegram_handle ||
        ia.discord_url,
      )
    : null;
  const risk = assessTokenRisk({
    mintAuthority: ia?.mint_authority,
    freezeAuthority: ia?.freeze_authority,
    isHoneypot: ia?.is_honeypot,
    gtScore: ia?.gt_score,
    gtVerified: ia?.gt_verified,
    top10Pct: top10,
    holderCount,
    totalReserveUsd: totalReserve,
    fdvUsd: n(ta.fdv_usd),
    volume24hUsd: vol24,
    oldestPoolAgeHours: oldestPool,
    hasSocials,
  });

  // Deterministic key observations (AI narrative is layered on separately).
  const observations: string[] = [];
  const vtl = ratio(vol24, totalReserve);
  if (isNum(vtl))
    observations.push(
      `24h volume is ${vtl.toFixed(1)}× total pooled liquidity ($${fmt(vol24)} vs $${fmt(totalReserve)}).`,
    );
  if (isNum(top10))
    observations.push(
      `The 10 largest holders control ${top10.toFixed(1)}% of supply.`,
    );
  if (poolRows.length) {
    const top = [...poolRows].sort(
      (a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0),
    )[0];
    observations.push(
      `Deepest pool: ${top.name} on ${top.dex ?? "unknown DEX"} with $${fmt(top.reserveUsd)} reserves.`,
    );
  }
  if (tx24.sells > 0)
    observations.push(
      `Buy/sell transaction ratio across top pools: ${(tx24.buys / tx24.sells).toFixed(2)} (${tx24.buys} buys, ${tx24.sells} sells).`,
    );
  if (isNum(holderGrowth))
    observations.push(
      `Holder count changed ${(holderGrowth * 100).toFixed(1)}% over the holder-chart window.`,
    );

  const missing = [
    ...unavailable,
    ...risk.factors
      .filter((f) => f.status === "unavailable")
      .map((f) => `${f.label}: not reported by CoinGecko`),
    "Team identity, audits, vesting schedules and off-chain agreements are not available from CoinGecko",
  ];

  return {
    token: {
      name: ta.name ?? ia?.name ?? null,
      symbol: ta.symbol ?? ia?.symbol ?? null,
      address,
      network,
      decimals: ta.decimals ?? null,
      image: ia?.image_url ?? ta.image_url ?? null,
      coingeckoId: ta.coingecko_coin_id ?? ia?.coingecko_coin_id ?? null,
      description: ia?.description ?? null,
      websites: ia?.websites ?? [],
      twitter: ia?.twitter_handle ?? null,
      telegram: ia?.telegram_handle ?? null,
      categories: ia?.categories ?? [],
      gtScoreDetails: ia?.gt_score_details ?? null,
    },
    market,
    liquidity,
    ownership,
    topHolders: holderList.slice(0, 10).map((h) => ({
      rank: h.rank ?? null,
      address: h.address,
      label: h.label ?? null,
      percentage: n(h.percentage),
      valueUsd: n(h.value),
    })),
    holderSeries,
    pools: poolRows.slice(0, 10).map((p) => ({
      ...p,
      health: poolHealth(p),
      metrics: pSrc ? poolMetrics(p, pSrc) : [],
    })),
    risk,
    observations,
    missing,
    sources: [tSrc, iSrc, pSrc, hSrc].filter(Boolean) as Source[],
    retrievedAt: token.meta.retrievedAt,
  };
}

export type TokenReport = Awaited<ReturnType<typeof buildTokenReport>>;
