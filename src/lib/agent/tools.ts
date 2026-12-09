import "server-only";
import { z } from "zod";
import type { Metric, Observation, Source } from "../provenance";
import {
  getDerivativesOverview,
  getUnderlyingDetail,
} from "../services/derivatives";
import { getIntelligenceFeed } from "../services/feed";
import {
  getCexLiquidity,
  getLiquidityStressMonitor,
} from "../services/liquidity";
import { getMarketOverview } from "../services/market";
import {
  buildTokenReport,
  isEvmAddress,
  isSolanaAddress,
} from "../services/onchain";
import {
  compareAssets,
  researchCategory,
  researchCoin,
  searchAll,
} from "../services/research";

/**
 * Ask TIDAL tool registry. Every tool calls the same deterministic services
 * the UI uses and returns:
 *   - `data`: a compact JSON payload given to the LLM (numbers already computed)
 *   - `metrics` / `observations`: traceable evidence surfaced in the answer
 * The LLM never computes figures itself; it only explains these outputs.
 */
export interface ToolResult {
  data: unknown;
  metrics: Metric[];
  observations: Observation[];
  sources: Source[];
  retrievedAt: string;
}

export interface ToolDef<I extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  input: I;
  run: (input: z.infer<I>) => Promise<ToolResult>;
}

const coinId = z
  .string()
  .regex(/^[a-z0-9-]{1,100}$/)
  .describe(
    "CoinGecko coin id, e.g. 'bitcoin', 'solana'. Use search_assets first if unsure.",
  );

const m = (ms: Metric[]) =>
  ms.map((x) => ({
    key: x.key,
    label: x.label,
    value: x.value,
    unit: x.unit,
    ...(x.value === null ? { unavailable: x.unavailableReason } : {}),
  }));
const o = (os: Observation[]) =>
  os.map((x) => ({
    title: x.title,
    asset: x.asset,
    severity: x.severity,
    confidence: x.confidence.level,
    explanation: x.explanation,
  }));
const now = () => new Date().toISOString();
const srcOf = (ms: Metric[]) => ms.flatMap((x) => x.sources);

function def<I extends z.ZodType>(d: ToolDef<I>): ToolDef<I> {
  return d;
}

export const TOOLS = [
  def({
    name: "search_assets",
    description:
      "Find CoinGecko coin ids and category ids matching a name or ticker. Use this to resolve user-mentioned assets before calling other tools.",
    input: z.object({ query: z.string().min(2).max(60) }),
    async run({ query }) {
      const r = await searchAll(query);
      return {
        data: r,
        metrics: [],
        observations: [],
        sources: [
          { endpoint: "/search", params: { query }, retrievedAt: now() },
        ],
        retrievedAt: now(),
      };
    },
  }),
  def({
    name: "get_market_overview",
    description:
      "Total crypto market cap, volume, BTC/ETH/SOL prices, dominance, trending coins and leading/lagging categories (24h).",
    input: z.object({}),
    async run() {
      const r = await getMarketOverview();
      return {
        data: {
          metrics: m(r.metrics),
          marketChange24hPct: r.marketChange24h,
          dominance: r.dominance,
          majors: r.majors.map((c) => ({
            id: c.id,
            symbol: c.symbol,
            price: c.price,
            change24hPct: c.change24h,
            change7dPct: c.change7d,
          })),
          trending: r.trending
            .slice(0, 7)
            .map((c) => ({
              id: c.id,
              symbol: c.symbol,
              change24hPct: c.change24h,
            })),
          leadingCategories: r.leadingCategories
            .slice(0, 5)
            .map((c) => ({
              id: c.id,
              name: c.name,
              change24hPct: c.change24h,
            })),
          laggingCategories: r.laggingCategories
            .slice(0, 5)
            .map((c) => ({
              id: c.id,
              name: c.name,
              change24hPct: c.change24h,
            })),
          fearGreed: r.fearGreed
            ? { value: r.fearGreed.value, sentiment: r.fearGreed.sentiment }
            : null,
        },
        metrics: r.metrics,
        observations: [],
        sources: [
          ...srcOf(r.metrics),
          r.majorsSource,
          r.trendingSource,
          r.categoriesSource,
        ],
        retrievedAt: r.retrievedAt,
      };
    },
  }),
  def({
    name: "get_intelligence_feed",
    description:
      "Current TIDAL observations across derivatives, sectors, unusual activity, Solana pools and liquidity, from deterministic detection rules.",
    input: z.object({
      category: z
        .enum([
          "all",
          "derivatives",
          "sector",
          "market",
          "onchain",
          "liquidity",
        ])
        .default("all"),
    }),
    async run({ category }) {
      const r = await getIntelligenceFeed(false);
      const obs = r.observations
        .filter((x) => category === "all" || x.category === category)
        .slice(0, 15);
      return {
        data: { observations: o(obs), modules: r.modules },
        metrics: [],
        observations: obs,
        sources: obs.flatMap((x) => srcOf(x.metrics)),
        retrievedAt: r.generatedAt,
      };
    },
  }),
  def({
    name: "get_coin_research",
    description:
      "Research report for one coin: price, market cap, FDV, volume, 7d/30d/90d/1y performance, volatility, drawdown, relative performance vs BTC and its sector, sector concentration and competitors.",
    input: z.object({ coin: coinId }),
    async run({ coin }) {
      const r = await researchCoin(coin);
      const all = [...r.metrics, ...r.relative, ...r.concentration];
      return {
        data: {
          coin: {
            id: r.coin.id,
            name: r.coin.name,
            symbol: r.coin.symbol,
            categories: r.coin.categories,
          },
          primaryCategory: r.primaryCategory,
          metrics: m(r.metrics),
          relative: m(r.relative),
          concentration: m(r.concentration),
          competitors: r.competitors.map((c) => ({
            id: c.id,
            symbol: c.symbol,
            marketCap: c.marketCap,
            change7dPct: c.change7d,
            change30dPct: c.change30d,
          })),
        },
        metrics: all,
        observations: [],
        sources: srcOf(all),
        retrievedAt: all[0]?.sources[0]?.retrievedAt ?? now(),
      };
    },
  }),
  def({
    name: "get_derivatives_overview",
    description:
      "Perpetual-futures positioning across major underlyings: open interest and its 24h change, funding, basis, turnover, and the price/open-interest regime for each.",
    input: z.object({ limit: z.number().int().min(5).max(40).default(20) }),
    async run({ limit }) {
      const r = await getDerivativesOverview(limit);
      return {
        data: {
          underlyings: r.summaries.map((s) => ({
            id: s.id,
            symbol: s.symbol,
            priceChange24hPct: s.priceChange24hPct,
            openInterestUsd: s.openInterestUsd,
            oiChange24hPct: s.oiChange24hPct,
            oiWeightedFundingPct: s.oiWeightedFundingPct,
            regime: s.regime,
            turnover: s.turnover,
          })),
          observations: o(r.observations.slice(0, 12)),
          note: "Open interest measures open contracts; every contract has a long and a short side, so OI does not indicate direction.",
        },
        metrics: [],
        observations: r.observations.slice(0, 12),
        sources: [r.sources.underlyings, r.sources.tickers],
        retrievedAt: r.retrievedAt,
      };
    },
  }),
  def({
    name: "get_derivatives_asset",
    description:
      "Detailed perpetual-futures investigation for one coin: open interest, OI change, funding by venue (min/max/weighted), basis, turnover, spot vs derivatives volume, regime, historical TIDAL snapshots, and observations.",
    input: z.object({ coin: coinId }),
    async run({ coin }) {
      const r = await getUnderlyingDetail(coin);
      if (!r)
        return {
          data: {
            error: "No derivatives market data on CoinGecko for this asset.",
          },
          metrics: [],
          observations: [],
          sources: [],
          retrievedAt: now(),
        };
      const s = r.summary;
      return {
        data: {
          asset: { id: s.id, symbol: s.symbol, name: s.name },
          regime: s.regime,
          metrics: m(s.metrics),
          venues: s.venues
            .slice(0, 10)
            .map((v) => ({
              exchange: v.exchange,
              symbol: v.symbol,
              openInterestUsd: v.openInterestUsd,
              fundingPct: v.fundingPct,
              basisPct: v.basisPct,
              spreadPct: v.spreadPct,
            })),
          performance: r.performance,
          snapshotsAvailable: r.history.length,
          observations: o(r.observations),
        },
        metrics: s.metrics,
        observations: r.observations,
        sources: srcOf(s.metrics),
        retrievedAt: s.metrics[0]?.sources[0]?.retrievedAt ?? now(),
      };
    },
  }),
  def({
    name: "get_token_report",
    description:
      "Onchain token investigation for a contract address: price, FDV, volume, liquidity and pool health, holder count and concentration, mint/freeze authority, honeypot check, GeckoTerminal score and a transparent risk assessment.",
    input: z.object({
      network: z
        .enum(["solana", "eth", "base", "bsc", "arbitrum"])
        .default("solana"),
      address: z.string().min(32).max(64),
    }),
    async run({ network, address }) {
      if (
        !(network === "solana"
          ? isSolanaAddress(address)
          : isEvmAddress(address))
      )
        throw new Error("Invalid token address for that network.");
      const r = await buildTokenReport(network, address);
      const all = [...r.market, ...r.liquidity, ...r.ownership];
      return {
        data: {
          token: {
            name: r.token.name,
            symbol: r.token.symbol,
            network,
            address,
          },
          market: m(r.market),
          liquidity: m(r.liquidity),
          ownership: m(r.ownership),
          risk: {
            summary: r.risk.summary,
            factors: r.risk.factors.map((f) => ({
              label: f.label,
              status: f.status,
              value: f.value,
              why: f.why,
            })),
          },
          unavailableSections: r.missing,
          findings: r.observations,
        },
        metrics: all,
        observations: [],
        sources: r.sources,
        retrievedAt: r.sources[0]?.retrievedAt ?? now(),
      };
    },
  }),
  def({
    name: "get_exchange_liquidity",
    description:
      "Centralised-exchange liquidity for a coin: ±2% order-book depth, bid-ask spreads and cross-venue price dispersion across USD-quoted markets.",
    input: z.object({ coin: coinId }),
    async run({ coin }) {
      const r = await getCexLiquidity(coin);
      return {
        data: {
          metrics: m(r.metrics),
          observations: o(r.observations),
          venues: r.venues.slice(0, 10),
        },
        metrics: r.metrics,
        observations: r.observations,
        sources: [r.source],
        retrievedAt: r.source.retrievedAt,
      };
    },
  }),
  def({
    name: "get_pool_stress",
    description:
      "Liquidity Stress Monitor for Solana DEX pools: volume relative to reserves, large price moves in thin pools, and reserve declines vs TIDAL snapshots. Reserves are not executable depth.",
    input: z.object({}),
    async run() {
      const r = await getLiquidityStressMonitor();
      return {
        data: {
          pools: r.pools
            .slice(0, 12)
            .map((p) => ({
              name: p.name,
              dex: p.dex,
              reserveUsd: p.reserveUsd,
              volume24hUsd: p.volume.h24,
              volumeToReserve: p.volumeToReserve,
              priceChange24hPct: p.priceChange.h24,
              health: p.health.label,
            })),
          observations: o(r.observations),
        },
        metrics: [],
        observations: r.observations,
        sources: [r.source],
        retrievedAt: r.retrievedAt,
      };
    },
  }),
  def({
    name: "compare_assets",
    description:
      "Compare 2–6 coins: indexed price performance over a period, realised volatility, max drawdown, market cap and returns.",
    input: z.object({
      coins: z.array(coinId).min(2).max(6),
      days: z.union([z.literal(30), z.literal(90), z.literal(365)]).default(90),
    }),
    async run({ coins, days }) {
      const r = await compareAssets(coins, days);
      return {
        data: {
          days,
          assets: r.assets.map((a) => ({
            id: a.id,
            symbol: a.symbol,
            marketCap: a.marketCap,
            change7dPct: a.change7d,
            change30dPct: a.change30d,
          })),
          series: r.series.map((s) => ({
            id: s.id,
            periodReturnPct: s.points.length
              ? (s.points.at(-1)!.v ?? 100) - 100
              : null,
            volatilityAnnualisedPct: s.volatility,
            maxDrawdownPct: s.drawdown,
          })),
          methodology: r.methodology,
        },
        metrics: [],
        observations: [],
        sources: [
          r.source,
          ...r.series
            .map((s) => s.source)
            .filter((s): s is Source => Boolean(s)),
        ],
        retrievedAt: r.source.retrievedAt,
      };
    },
  }),
  def({
    name: "get_sector",
    description:
      "Sector/category report: market cap, 24h change, breadth, median 7d change, concentration, leaders and laggards.",
    input: z.object({
      category: z
        .string()
        .regex(/^[a-z0-9-]{1,120}$/)
        .describe("CoinGecko category id, e.g. 'meme-token', 'layer-1'."),
    }),
    async run({ category }) {
      const r = await researchCategory(category);
      if (!r)
        return {
          data: { error: "Category not found." },
          metrics: [],
          observations: [],
          sources: [],
          retrievedAt: now(),
        };
      return {
        data: {
          category: r.category.name,
          metrics: m(r.metrics),
          leaders: r.leaders.map((c) => ({
            symbol: c.symbol,
            change7dPct: c.change7d,
          })),
          laggards: r.laggards.map((c) => ({
            symbol: c.symbol,
            change7dPct: c.change7d,
          })),
        },
        metrics: r.metrics,
        observations: [],
        sources: srcOf(r.metrics),
        retrievedAt: r.metrics[0]?.sources[0]?.retrievedAt ?? now(),
      };
    },
  }),
] as const;

export type ToolName = (typeof TOOLS)[number]["name"];

export function getTool(name: string): ToolDef | undefined {
  return (TOOLS as readonly ToolDef[]).find((t) => t.name === name);
}
