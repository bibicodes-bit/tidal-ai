import "server-only";
import {
  getDerivativeTickers,
  getDerivativesExchanges,
  getMarketChart,
  getMarkets,
  getUnderlyings,
} from "../coingecko/endpoints";
import {
  detectDerivatives,
  summariseUnderlying,
  type UnderlyingSummary,
} from "../analytics/derivatives";
import { isNum, maxDrawdown, realisedVolatility } from "../analytics/math";
import { getRules } from "../analytics/rules";
import type { Observation, Source } from "../provenance";
import { getStore } from "../store";

const metaSrc = (m: {
  endpoint: string;
  params: Record<string, string>;
  retrievedAt: string;
}): Source => ({
  endpoint: m.endpoint,
  params: m.params,
  retrievedAt: m.retrievedAt,
});

/** Overview: one row per underlying (top by open interest), with venue aggregates. */
export async function getDerivativesOverview(limit = 60) {
  const rules = getRules();
  const [unders, tickers] = await Promise.all([
    getUnderlyings(3),
    getDerivativeTickers(6),
  ]);
  const top = unders.data
    .filter((u) => u.underlying_type === "coin" && isNum(u.open_interest))
    .sort((a, b) => (b.open_interest ?? 0) - (a.open_interest ?? 0))
    .slice(0, limit);

  // Spot volume for derivatives/spot ratio (one batched /coins/markets call).
  const spot = await getMarkets({
    ids: top.map((u) => u.id),
    perPage: 250,
    priceChange: "24h",
  }).catch(() => null);
  const spotMap = new Map(
    spot?.data.map((c) => [
      c.id,
      { v: c.total_volume ?? null, mc: c.market_cap ?? null },
    ]) ?? [],
  );
  const spotSrc = spot ? metaSrc(spot.meta) : null;

  const su = metaSrc(unders.meta);
  const st = metaSrc(tickers.meta);
  const summaries = top.map((u) =>
    summariseUnderlying(
      u,
      tickers.data,
      su,
      st,
      rules,
      spotSrc
        ? {
            volume24hUsd: spotMap.get(u.id)?.v ?? null,
            marketCapUsd: spotMap.get(u.id)?.mc ?? null,
            source: { ...spotSrc, assetId: u.id, period: "24h" },
          }
        : undefined,
    ),
  );
  const now = new Date();
  const observations = summaries.flatMap((s) =>
    detectDerivatives(s, rules, now),
  );

  // Persist a snapshot so TIDAL can build its own OI/funding history over time.
  void recordSnapshots(summaries).catch(() => undefined);

  return {
    summaries: summaries.map(({ venues, ...rest }) => ({
      ...rest,
      venues: venues.slice(0, 0),
    })), // venues trimmed for list view
    observations,
    tickerCount: tickers.data.length,
    underlyingCount: unders.data.length,
    sources: { underlyings: su, tickers: st, spot: spotSrc },
    retrievedAt: unders.meta.retrievedAt,
  };
}

export async function getExchanges() {
  const res = await getDerivativesExchanges();
  return { exchanges: res.data, source: metaSrc(res.meta) };
}

/** Detailed investigation for one underlying. */
export async function getUnderlyingDetail(id: string) {
  const rules = getRules();
  const [unders, tickers, chart, spot] = await Promise.all([
    getUnderlyings(3),
    getDerivativeTickers(6),
    getMarketChart(id, 30).catch(() => null),
    getMarkets({ ids: [id], perPage: 1, priceChange: "24h,7d,30d" }).catch(
      () => null,
    ),
  ]);
  const u = unders.data.find((x) => x.id === id);
  if (!u) return null;
  const spotCoin = spot?.data[0];
  const summary: UnderlyingSummary = summariseUnderlying(
    u,
    tickers.data,
    metaSrc(unders.meta),
    metaSrc(tickers.meta),
    rules,
    spot
      ? {
          volume24hUsd: spotCoin?.total_volume ?? null,
          marketCapUsd: spotCoin?.market_cap ?? null,
          source: { ...metaSrc(spot.meta), assetId: id, period: "24h" },
        }
      : undefined,
  );
  const observations: Observation[] = detectDerivatives(summary, rules);
  const prices = chart?.data.prices.map((p) => p[1]).filter(isNum) ?? [];
  const history = await getStore()
    .listSnapshots("underlying", id, 500)
    .catch(() => []);

  return {
    summary,
    observations,
    performance: {
      change7d: spotCoin?.price_change_percentage_7d_in_currency ?? null,
      change30d: spotCoin?.price_change_percentage_30d_in_currency ?? null,
      volatility30dAnnualised: realisedVolatility(prices, 24 * 365), // hourly points for 30d range
      maxDrawdown30d: maxDrawdown(prices),
    },
    chart: chart
      ? {
          prices: chart.data.prices.map(([t, p]) => ({ t, price: p })),
          volumes: chart.data.total_volumes.map(([t, v]) => ({ t, volume: v })),
          source: { ...metaSrc(chart.meta), assetId: id, period: "30d" },
        }
      : null,
    history: history.map((h) => ({
      t: h.capturedAt,
      ...(h.data as Record<string, number | null>),
    })),
  };
}

async function recordSnapshots(summaries: UnderlyingSummary[]) {
  const store = getStore();
  const last = await store.lastSnapshotAt("underlying");
  // At most one snapshot set per 15 minutes.
  if (last && Date.now() - Date.parse(last) < 15 * 60_000) return;
  await store.saveSnapshots(
    summaries.slice(0, 40).map((s) => ({
      kind: "underlying",
      ref: s.id,
      data: {
        price: s.price,
        openInterestUsd: s.openInterestUsd,
        oiChange24hPct: s.oiChange24hPct,
        fundingPct: s.oiWeightedFundingPct ?? s.fundingPct,
        volume24hUsd: s.derivativesVolume24hUsd,
      },
    })),
  );
}
