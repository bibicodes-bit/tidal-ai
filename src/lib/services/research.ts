import "server-only";
import { fmtUsd } from "../format";
import {
  getCategories,
  getCoin,
  getGlobal,
  getMarketChart,
  getMarkets,
  getTrending,
  getUnderlyings,
  search,
} from "../coingecko/endpoints";
import type { MarketCoin } from "../coingecko/schemas";
import {
  hhi,
  isNum,
  maxDrawdown,
  median,
  pctChange,
  realisedVolatility,
  topNShare,
  valueAgo,
} from "../analytics/math";
import {
  derivedMetric,
  rawMetric,
  type Metric,
  type Source,
} from "../provenance";
import { toAssetCard } from "./market";

const metaSrc = (
  m: { endpoint: string; params: Record<string, string>; retrievedAt: string },
  extra: Partial<Source> = {},
): Source => ({
  endpoint: m.endpoint,
  params: m.params,
  retrievedAt: m.retrievedAt,
  ...extra,
});

const DAY = 86_400_000;
/** Categories that describe ecosystems/portfolios rather than what a project does. */
const GENERIC_CATEGORY =
  /ecosystem|portfolio|index|holdings|made in|launchpad|alleged|binance|coinbase|proof of|fdv|pantera|a16z|multicoin|delphi|polychain|paradigm|galaxy|dwf|gmci|layer 1 \(l1\)/i;

export async function searchAll(q: string) {
  const res = await search(q);
  return {
    coins: res.data.coins.slice(0, 8).map((c) => ({
      id: c.id,
      name: c.name,
      symbol: c.symbol.toUpperCase(),
      rank: c.market_cap_rank ?? null,
      thumb: c.thumb ?? null,
    })),
    categories: (res.data.categories ?? [])
      .slice(0, 5)
      .map((c) => ({ id: String(c.id), name: c.name })),
  };
}

/** Resolve CoinGecko category names (from /coins/{id}) to category ids (from /coins/categories). */
async function resolveCategories(names: string[]) {
  const cats = await getCategories("market_cap_desc");
  const byName = new Map(cats.data.map((c) => [c.name.toLowerCase(), c]));
  return {
    matched: names
      .map((n) => byName.get(n.toLowerCase()))
      .filter((c): c is NonNullable<typeof c> => Boolean(c)),
    source: metaSrc(cats.meta),
  };
}

function seriesPerformance(prices: [number, number | null][]) {
  const vals = prices.map((p) => p[1]).filter(isNum);
  const last = vals.at(-1) ?? null;
  return {
    d7: pctChange(valueAgo(prices, 7 * DAY), last),
    d30: pctChange(valueAgo(prices, 30 * DAY), last),
    d90: pctChange(valueAgo(prices, 90 * DAY), last),
    d365: pctChange(valueAgo(prices, 365 * DAY), last),
  };
}

/** Full coin research report. */
export async function researchCoin(id: string) {
  const [coin, chart, btcChart] = await Promise.all([
    getCoin(id),
    getMarketChart(id, 365),
    id === "bitcoin" ? null : getMarketChart("bitcoin", 365).catch(() => null),
  ]);
  const c = coin.data;
  const md = c.market_data;
  const cSrc = metaSrc(coin.meta, { assetId: id });
  const chSrc = metaSrc(chart.meta, { assetId: id, period: "365d" });
  const prices = chart.data.prices;
  const daily = prices.map((p) => p[1]).filter(isNum);
  const perf = seriesPerformance(prices);
  const btcPerf = btcChart ? seriesPerformance(btcChart.data.prices) : null;

  // Category & competitors: first specific category that exists in /coins/categories
  const catNames = (c.categories ?? []).filter((x): x is string => Boolean(x));
  const { matched, source: catSrc } = await resolveCategories(catNames);
  const primary =
    matched.find((m) => !GENERIC_CATEGORY.test(m.name)) ?? matched[0] ?? null;
  let peers: MarketCoin[] = [];
  let peersSrc: Source | null = null;
  if (primary) {
    const pm = await getMarkets({
      category: primary.id,
      perPage: 50,
      priceChange: "24h,7d,30d,1y",
    }).catch(() => null);
    if (pm) {
      peers = pm.data;
      peersSrc = metaSrc(pm.meta, { period: "snapshot" });
    }
  }
  const peerCaps = peers.map((p) => p.market_cap ?? 0).filter((x) => x > 0);
  const rankInCategory = peers.findIndex((p) => p.id === id);
  const competitors = peers
    .filter((p) => p.id !== id)
    .slice(0, 8)
    .map(toAssetCard);
  const self = peers.find((p) => p.id === id);
  const catMedian30d = median(
    peers.map((p) => p.price_change_percentage_30d_in_currency as number),
  );

  // Derivatives presence (optional)
  const unders = await getUnderlyings(3).catch(() => null);
  const und = unders?.data.find((u) => u.id === id) ?? null;

  const mcapSeries = chart.data.market_caps;
  const metrics: Metric[] = [
    rawMetric("price", "Price", md?.current_price?.usd, "price", {
      ...cSrc,
      period: "snapshot",
    }),
    rawMetric("market_cap", "Market cap", md?.market_cap?.usd, "usd", {
      ...cSrc,
      period: "snapshot",
    }),
    rawMetric(
      "fdv",
      "Fully diluted valuation",
      md?.fully_diluted_valuation?.usd,
      "usd",
      { ...cSrc, period: "snapshot" },
    ),
    rawMetric(
      "volume_24h",
      "Trading volume 24h",
      md?.total_volume?.usd,
      "usd",
      { ...cSrc, period: "24h" },
    ),
    rawMetric("rank", "Market-cap rank", c.market_cap_rank, "count", cSrc),
    derivedMetric(
      "perf_7d",
      "Performance 7d",
      perf.d7,
      "pct",
      [chSrc],
      "Price now vs closest daily price ≥7 days earlier (/market_chart?days=365).",
    ),
    derivedMetric(
      "perf_30d",
      "Performance 30d",
      perf.d30,
      "pct",
      [chSrc],
      "Price now vs ~30 days earlier.",
    ),
    derivedMetric(
      "perf_90d",
      "Performance 90d",
      perf.d90,
      "pct",
      [chSrc],
      "Price now vs ~90 days earlier.",
    ),
    derivedMetric(
      "perf_1y",
      "Performance 1y",
      perf.d365,
      "pct",
      [chSrc],
      "Price now vs ~365 days earlier (null if the coin is younger).",
    ),
    derivedMetric(
      "vol_90d",
      "Realised volatility (90d, annualised)",
      realisedVolatility(daily.slice(-91), 365),
      "pct",
      [chSrc],
      "Std. dev. of daily log returns over 90 days × √365.",
    ),
    derivedMetric(
      "max_dd_1y",
      "Max drawdown (1y)",
      maxDrawdown(daily),
      "pct",
      [chSrc],
      "Largest peak-to-trough decline of daily prices over the window.",
    ),
    derivedMetric(
      "mcap_growth_1y",
      "Market-cap growth (1y)",
      pctChange(
        valueAgo(mcapSeries, 365 * DAY),
        mcapSeries.at(-1)?.[1] ?? null,
      ),
      "pct",
      [chSrc],
      "Market cap now vs ~365 days earlier.",
    ),
    derivedMetric(
      "turnover",
      "Volume / market cap",
      isNum(md?.total_volume?.usd) &&
        isNum(md?.market_cap?.usd) &&
        md!.market_cap!.usd! > 0
        ? md!.total_volume!.usd! / md!.market_cap!.usd!
        : null,
      "ratio",
      [cSrc],
      "24h volume ÷ market cap.",
    ),
  ];
  const relative: Metric[] = [
    derivedMetric(
      "rel_btc_30d",
      "Relative to BTC (30d)",
      btcPerf && isNum(perf.d30) && isNum(btcPerf.d30)
        ? perf.d30 - btcPerf.d30
        : null,
      "pct",
      btcChart
        ? [chSrc, metaSrc(btcChart.meta, { assetId: "bitcoin" })]
        : [chSrc],
      "30d performance − BTC 30d performance (percentage points).",
      undefined,
      id === "bitcoin" ? "Asset is BTC" : undefined,
    ),
    derivedMetric(
      "rel_btc_1y",
      "Relative to BTC (1y)",
      btcPerf && isNum(perf.d365) && isNum(btcPerf.d365)
        ? perf.d365 - btcPerf.d365
        : null,
      "pct",
      btcChart
        ? [chSrc, metaSrc(btcChart.meta, { assetId: "bitcoin" })]
        : [chSrc],
      "1y performance − BTC 1y performance (pp).",
    ),
    derivedMetric(
      "rel_cat_30d",
      `Relative to ${primary?.name ?? "category"} median (30d)`,
      isNum(self?.price_change_percentage_30d_in_currency) &&
        isNum(catMedian30d)
        ? self!.price_change_percentage_30d_in_currency! - catMedian30d
        : null,
      "pct",
      peersSrc ? [peersSrc] : [],
      "Coin 30d change − median 30d change of the category's top-50 coins (pp).",
      undefined,
      primary ? undefined : "No matching category",
    ),
  ];
  const concentration: Metric[] = primary
    ? [
        rawMetric(
          "cat_mcap",
          `${primary.name} market cap`,
          primary.market_cap,
          "usd",
          { ...catSrc, assetId: primary.id },
        ),
        rawMetric(
          "cat_change",
          `${primary.name} market cap Δ24h`,
          primary.market_cap_change_24h,
          "pct",
          { ...catSrc, assetId: primary.id, period: "24h" },
        ),
        derivedMetric(
          "share_of_cat",
          "Share of category market cap (top 50)",
          self?.market_cap && peerCaps.length
            ? (self.market_cap / peerCaps.reduce((s, x) => s + x, 0)) * 100
            : null,
          "pct",
          peersSrc ? [peersSrc] : [],
          "Coin market cap ÷ Σ market caps of the category's top-50 coins.",
        ),
        derivedMetric(
          "cat_top3",
          "Top-3 concentration in category",
          topNShare(peerCaps, 3),
          "pct",
          peersSrc ? [peersSrc] : [],
          "Σ top-3 market caps ÷ Σ top-50 market caps.",
        ),
        derivedMetric(
          "cat_hhi",
          "Category HHI",
          hhi(peerCaps.map((x) => x / peerCaps.reduce((s, y) => s + y, 0))),
          "count",
          peersSrc ? [peersSrc] : [],
          "Herfindahl–Hirschman Index of market-cap shares among the top 50 (0–10,000; >2,500 = highly concentrated).",
        ),
        derivedMetric(
          "rank_in_cat",
          "Rank in category",
          rankInCategory >= 0 ? rankInCategory + 1 : null,
          "count",
          peersSrc ? [peersSrc] : [],
          "Position by market cap within the category's top-50 list.",
          undefined,
          "Not in the category's top 50 by market cap",
        ),
      ]
    : [];

  // Data-derived developments (CoinGecko has no news feed).
  const trending = await getTrending().catch(() => null);
  const developments: string[] = [];
  if (trending?.data.coins.some((x) => x.item.id === id))
    developments.push(
      `${c.name} is currently on CoinGecko's trending list (search activity).`,
    );
  if (und && isNum(und.open_interest))
    developments.push(
      isNum(und.open_interest_change_percentage_24h)
        ? (() => {
            const move = describeMove(und.open_interest_change_percentage_24h);
            return `Derivatives: aggregate open interest ${move} over 24h ${move === "was unchanged" ? "at" : "to"} ${fmtUsd(und.open_interest)}.`;
          })()
        : `Derivatives: aggregate open interest is ${fmtUsd(und.open_interest)} (24h change unavailable).`,
    );
  if (primary && isNum(primary.market_cap_change_24h))
    developments.push(
      `Its primary category (${primary.name}) market cap ${describeMove(primary.market_cap_change_24h)} in 24h.`,
    );
  if (
    isNum(md?.price_change_percentage_24h) &&
    Math.abs(md!.price_change_percentage_24h!) > 10
  )
    developments.push(
      `Price ${describeMove(md!.price_change_percentage_24h!)} in the last 24h.`,
    );

  return {
    coin: {
      id: c.id,
      name: c.name,
      symbol: c.symbol.toUpperCase(),
      image: c.image?.large ?? null,
      categories: catNames,
      description: (c.description?.en ?? "")
        .replace(/<[^>]+>/g, "")
        .slice(0, 600),
      genesisDate: c.genesis_date ?? null,
      platforms: c.platforms ?? {},
    },
    primaryCategory: primary ? { id: primary.id, name: primary.name } : null,
    metrics,
    relative,
    concentration,
    competitors,
    chart: prices.map(([t, p], i) => ({
      t,
      price: p,
      marketCap: chart.data.market_caps[i]?.[1] ?? null,
      volume: chart.data.total_volumes[i]?.[1] ?? null,
    })),
    btcChart: btcChart?.data.prices.map(([t, p]) => ({ t, price: p })) ?? null,
    derivatives: und
      ? {
          openInterestUsd: und.open_interest ?? null,
          oiChange24hPct: und.open_interest_change_percentage_24h ?? null,
          fundingPct: und.funding_rate ?? null,
          source: metaSrc(unders!.meta, { assetId: id }),
        }
      : null,
    developments,
    sources: [cSrc, chSrc, catSrc, peersSrc].filter(Boolean) as Source[],
    retrievedAt: coin.meta.retrievedAt,
  };
}
export type CoinResearch = Awaited<ReturnType<typeof researchCoin>>;

/** Category / sector report. */
export async function researchCategory(categoryId: string) {
  const [cats, mk, global] = await Promise.all([
    getCategories("market_cap_desc"),
    getMarkets({
      category: categoryId,
      perPage: 100,
      priceChange: "24h,7d,30d",
    }),
    getGlobal(),
  ]);
  const cat = cats.data.find((c) => c.id === categoryId);
  if (!cat) return null;
  const coins = mk.data;
  const caps = coins.map((c) => c.market_cap ?? 0).filter((x) => x > 0);
  const total = caps.reduce((s, x) => s + x, 0);
  const mSrc = metaSrc(mk.meta, { assetId: categoryId });
  const cSrc = metaSrc(cats.meta, { assetId: categoryId });
  const ch24 = coins
    .map(
      (c) =>
        c.price_change_percentage_24h_in_currency ??
        c.price_change_percentage_24h,
    )
    .filter(isNum);
  const ch7 = coins
    .map((c) => c.price_change_percentage_7d_in_currency)
    .filter(isNum);
  const marketCh =
    global.data.data.market_cap_change_percentage_24h_usd ?? null;

  return {
    category: { id: cat.id, name: cat.name, content: cat.content ?? null },
    metrics: [
      rawMetric("mcap", "Category market cap", cat.market_cap, "usd", cSrc),
      rawMetric(
        "change_24h",
        "Market cap Δ24h",
        cat.market_cap_change_24h,
        "pct",
        { ...cSrc, period: "24h" },
      ),
      rawMetric("volume_24h", "Category volume 24h", cat.volume_24h, "usd", {
        ...cSrc,
        period: "24h",
      }),
      derivedMetric(
        "rel_market",
        "Relative to total market (24h)",
        isNum(cat.market_cap_change_24h) && isNum(marketCh)
          ? cat.market_cap_change_24h - marketCh
          : null,
        "pct",
        [cSrc, metaSrc(global.meta)],
        "Category Δ24h − total crypto market cap Δ24h (pp).",
      ),
      derivedMetric(
        "breadth_24h",
        "Breadth: coins up (24h)",
        ch24.length
          ? (ch24.filter((x) => x > 0).length / ch24.length) * 100
          : null,
        "pct",
        [mSrc],
        "Share of the category's top-100 coins with positive 24h price change.",
      ),
      derivedMetric(
        "breadth_7d",
        "Breadth: coins up (7d)",
        ch7.length
          ? (ch7.filter((x) => x > 0).length / ch7.length) * 100
          : null,
        "pct",
        [mSrc],
        "Share with positive 7d change.",
      ),
      derivedMetric(
        "median_7d",
        "Median 7d change",
        median(ch7),
        "pct",
        [mSrc],
        "Median 7d price change of the top-100 coins.",
      ),
      derivedMetric(
        "top1",
        "Largest coin's share",
        topNShare(caps, 1),
        "pct",
        [mSrc],
        "Largest market cap ÷ Σ market caps (top 100).",
      ),
      derivedMetric(
        "top5",
        "Top-5 concentration",
        topNShare(caps, 5),
        "pct",
        [mSrc],
        "Σ top-5 market caps ÷ Σ (top 100).",
      ),
      derivedMetric(
        "hhi",
        "HHI",
        total ? hhi(caps.map((x) => x / total)) : null,
        "count",
        [mSrc],
        "Herfindahl–Hirschman Index on market-cap shares (0–10,000).",
      ),
    ],
    coins: coins.slice(0, 25).map(toAssetCard),
    leaders: [...coins]
      .filter((c) => (c.market_cap ?? 0) > 10_000_000)
      .sort(
        (a, b) =>
          (b.price_change_percentage_7d_in_currency ?? -1e9) -
          (a.price_change_percentage_7d_in_currency ?? -1e9),
      )
      .slice(0, 5)
      .map(toAssetCard),
    laggards: [...coins]
      .filter((c) => (c.market_cap ?? 0) > 10_000_000)
      .sort(
        (a, b) =>
          (a.price_change_percentage_7d_in_currency ?? 1e9) -
          (b.price_change_percentage_7d_in_currency ?? 1e9),
      )
      .slice(0, 5)
      .map(toAssetCard),
    sources: [cSrc, mSrc, metaSrc(global.meta)],
    retrievedAt: mk.meta.retrievedAt,
  };
}

/** Compare several assets: indexed performance + key metrics. */
export async function compareAssets(ids: string[], days = 90) {
  const list = ids.slice(0, 6);
  const [mk, charts] = await Promise.all([
    getMarkets({
      ids: list,
      perPage: list.length,
      priceChange: "24h,7d,30d,1y",
    }),
    Promise.all(list.map((id) => getMarketChart(id, days).catch(() => null))),
  ]);
  const series = list.map((id, i) => {
    const ch = charts[i];
    const pts = ch?.data.prices ?? [];
    const base = pts.find((p) => isNum(p[1]))?.[1] ?? null;
    return {
      id,
      source: ch ? metaSrc(ch.meta, { assetId: id, period: `${days}d` }) : null,
      points: pts.map(([t, p]) => ({
        t,
        v: isNum(p) && isNum(base) && base ? (p / base) * 100 : null,
      })),
      // CoinGecko granularity: 1 day → 5-minutely, 2–90 days → hourly, >90 days → daily.
      volatility: realisedVolatility(
        pts.map((p) => p[1]).filter(isNum),
        days > 90 ? 365 : days > 1 ? 365 * 24 : 365 * 288,
      ),
      drawdown: maxDrawdown(pts.map((p) => p[1]).filter(isNum)),
    };
  });
  return {
    assets: mk.data.map(toAssetCard),
    series,
    methodology: `Indexed performance: each price series from /coins/{id}/market_chart?days=${days} is divided by its first value × 100. Volatility: annualised std. dev. of log returns at the series' native granularity.`,
    source: metaSrc(mk.meta),
    days,
  };
}

/** "rose 7.7%" / "fell 2.1%" / "was unchanged" — direction in words, magnitude unsigned. */
export function describeMove(pct: number, decimals = 1): string {
  const v = Number(pct.toFixed(decimals));
  if (v === 0) return "was unchanged";
  return `${v > 0 ? "rose" : "fell"} ${Math.abs(v).toFixed(decimals)}%`;
}
