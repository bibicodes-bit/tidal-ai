import "server-only";
import { getMarkets, onchainToken } from "../coingecko/endpoints";
import { CoinGeckoError } from "../coingecko/client";
import { percentileRank } from "../analytics/math";
import { derivedMetric, type Metric, type Source } from "../provenance";
import { getCexLiquidity } from "./liquidity";
import { buildTokenReport, isEvmAddress, isSolanaAddress } from "./onchain";
import { compareAssets, researchCoin } from "./research";

/**
 * Founder Intelligence: a project's verifiable market position.
 * Uses ONLY CoinGecko market data. It does not (and cannot) report
 * partnerships, users, revenue or product adoption.
 */
export async function founderReport(input: {
  coin?: string;
  network?: string;
  address?: string;
  peers?: string[];
}) {
  let coinId = input.coin ?? null;
  let token: Awaited<ReturnType<typeof buildTokenReport>> | null = null;
  if (!coinId && input.network && input.address) {
    token = await buildTokenReport(input.network, input.address);
    coinId = token.token.coingeckoId;
  }

  if (!coinId) {
    // Onchain-only project (not listed on CoinGecko's coin pages).
    const peers = await Promise.all(
      (input.peers ?? []).slice(0, 5).map(async (addr) => {
        try {
          const t = await onchainToken(input.network ?? "solana", addr);
          const a = t.data.data.attributes;
          return {
            address: addr,
            name: a.name ?? null,
            symbol: a.symbol ?? null,
            priceUsd: Number(a.price_usd) || null,
            fdvUsd: Number(a.fdv_usd) || null,
            volume24hUsd: Number(a.volume_usd?.h24) || null,
            liquidityUsd: Number(a.total_reserve_in_usd) || null,
            source: {
              endpoint: t.meta.endpoint,
              retrievedAt: t.meta.retrievedAt,
              network: input.network,
              address: addr,
            } as Source,
          };
        } catch (e) {
          return {
            address: addr,
            error:
              e instanceof CoinGeckoError ? e.publicMessage : "Unavailable",
          };
        }
      }),
    );
    return {
      mode: "onchain" as const,
      coin: null,
      token,
      research: null,
      liquidity: null,
      comparison: null,
      onchainPeers: peers,
      unlistedPeers: [] as string[],
      position: [] as Metric[],
      notes: notes(),
    };
  }

  const research = await researchCoin(coinId);
  // Competitors given as contract addresses are resolved to their CoinGecko
  // listing (same as the main token). Unlisted ones can't be compared on
  // coin market data, so they are returned separately rather than dropped.
  const unlistedPeers: string[] = [];
  const resolved = input.peers?.length
    ? await Promise.all(
        input.peers.slice(0, 5).map(async (p) => {
          if (!(isSolanaAddress(p) || isEvmAddress(p))) return p;
          const t = await onchainToken(input.network ?? "solana", p).catch(
            () => null,
          );
          const id = t?.data.data.attributes.coingecko_coin_id;
          if (id) return id;
          unlistedPeers.push(p);
          return null;
        }),
      )
    : research.competitors.map((c) => c.id);
  const peerIds = [
    ...new Set(resolved.filter((p): p is string => Boolean(p) && p !== coinId)),
  ].slice(0, 5);
  const [liquidity, comparison, peerMarkets] = await Promise.all([
    getCexLiquidity(coinId).catch(() => null),
    compareAssets([coinId, ...peerIds], 365).catch(() => null),
    research.primaryCategory
      ? getMarkets({
          category: research.primaryCategory.id,
          perPage: 100,
          priceChange: "24h,7d,30d,1y",
        }).catch(() => null)
      : Promise.resolve(null),
  ]);

  const position: Metric[] = [];
  if (peerMarkets) {
    const src: Source = {
      endpoint: peerMarkets.meta.endpoint,
      params: peerMarkets.meta.params,
      retrievedAt: peerMarkets.meta.retrievedAt,
    };
    const self = peerMarkets.data.find((c) => c.id === coinId);
    const mc = peerMarkets.data.map((c) => c.market_cap ?? 0);
    const vol = peerMarkets.data.map((c) => c.total_volume ?? 0);
    const p30 = peerMarkets.data
      .map((c) => c.price_change_percentage_30d_in_currency)
      .filter((x): x is number => typeof x === "number");
    position.push(
      derivedMetric(
        "mcap_percentile",
        `Market-cap percentile in ${research.primaryCategory!.name}`,
        self?.market_cap ? percentileRank(self.market_cap, mc) : null,
        "pct",
        [src],
        "Percentile rank of the project's market cap among the category's top-100 coins.",
        undefined,
        "Project not in the category's top 100",
      ),
      derivedMetric(
        "volume_percentile",
        "Volume percentile in category",
        self?.total_volume ? percentileRank(self.total_volume, vol) : null,
        "pct",
        [src],
        "Percentile rank of 24h volume among the category's top-100 coins.",
      ),
      derivedMetric(
        "perf30_percentile",
        "30d performance percentile in category",
        typeof self?.price_change_percentage_30d_in_currency === "number"
          ? percentileRank(self.price_change_percentage_30d_in_currency, p30)
          : null,
        "pct",
        [src],
        "Percentile rank of 30d price change among category peers.",
      ),
    );
  }
  return {
    mode: "coin" as const,
    coin: research.coin,
    token,
    research,
    liquidity,
    comparison,
    onchainPeers: null,
    unlistedPeers,
    position,
    notes: notes(),
  };
}

function notes() {
  return [
    "All figures come from CoinGecko market data and TIDAL's deterministic calculations.",
    "TIDAL does not report partnerships, product adoption, users or revenue — these are not available from verifiable market data sources used here.",
    "Competitors are selected from CoinGecko's category membership (or your own list) and ranked by market cap.",
  ];
}
