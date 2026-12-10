import "server-only";
import type { z } from "zod";
import {
  cgGet,
  CoinGeckoError,
  type CGResponse,
  type QueryParams,
} from "./client";
import * as S from "./schemas";

/**
 * Validates a network id before it is placed in a URL path, so a stored or
 * user-supplied value can never change which CoinGecko endpoint is called.
 */
export function networkSegment(network: string): string {
  if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(network))
    throw new CoinGeckoError(
      "BAD_REQUEST",
      "Invalid network id.",
      "/onchain/networks/{network}",
    );
  return encodeURIComponent(network);
}

/**
 * Typed, validated wrappers for every CoinGecko endpoint TIDAL uses.
 * Each was verified against live responses on the configured plan.
 * TTLs are chosen to respect the upstream cache/update frequency.
 */

async function getValidated<Sch extends z.ZodTypeAny>(
  endpoint: string,
  schema: Sch,
  params?: QueryParams,
  ttl = 60,
): Promise<CGResponse<z.infer<Sch>>> {
  const res = await cgGet<unknown>(endpoint, { params, ttl });
  const parsed = schema.safeParse(res.data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new CoinGeckoError(
      "INVALID_RESPONSE",
      `Unexpected response shape from ${endpoint}: ${issue?.path.join(".")} ${issue?.message}`,
      endpoint,
    );
  }
  return { data: parsed.data, meta: res.meta };
}

// ------------------------------------------------------------------ market
export const getGlobal = () =>
  getValidated("/global", S.GlobalSchema, undefined, 120);
export const getTrending = () =>
  getValidated("/search/trending", S.TrendingSchema, undefined, 300);
export const getCategories = (order = "market_cap_desc") =>
  getValidated("/coins/categories", S.CategoriesSchema, { order }, 300);

export function getMarkets(opts: {
  ids?: string[];
  category?: string;
  perPage?: number;
  page?: number;
  order?: string;
  priceChange?: string;
}) {
  return getValidated(
    "/coins/markets",
    S.MarketsSchema,
    {
      vs_currency: "usd",
      ids: opts.ids?.length ? opts.ids : undefined,
      category: opts.category,
      per_page: opts.perPage ?? 100,
      page: opts.page ?? 1,
      order: opts.order ?? "market_cap_desc",
      price_change_percentage: opts.priceChange ?? "1h,24h,7d,30d,1y",
    },
    60,
  );
}

export const getCoin = (id: string) =>
  getValidated(
    `/coins/${encodeURIComponent(id)}`,
    S.CoinDetailSchema,
    {
      localization: false,
      tickers: false,
      community_data: false,
      developer_data: false,
      sparkline: false,
    },
    300,
  );

export const getMarketChart = (id: string, days: number | "max") =>
  getValidated(
    `/coins/${encodeURIComponent(id)}/market_chart`,
    S.MarketChartSchema,
    { vs_currency: "usd", days },
    days === 1 ? 120 : 900,
  );

export const getCoinTickers = (id: string) =>
  getValidated(
    `/coins/${encodeURIComponent(id)}/tickers`,
    S.CoinTickersSchema,
    { depth: true, order: "volume_desc", include_exchange_logo: false },
    120,
  );

export const search = (query: string) =>
  getValidated("/search", S.SearchSchema, { query }, 600);

// ------------------------------------------------------------- derivatives
/** All derivative tickers. per_page max is 250 (verified: 400 above that). */
export async function getDerivativeTickers(maxPages = 4) {
  const all: z.infer<typeof S.DerivativeTickerSchema>[] = [];
  let meta: CGResponse<unknown>["meta"] | null = null;
  for (let page = 1; page <= maxPages; page++) {
    const res = await getValidated(
      "/derivatives",
      S.DerivativesSchema,
      { per_page: 250, page },
      120,
    );
    meta ??= res.meta;
    all.push(...res.data);
    if (res.data.length < 250) break;
  }
  return { data: all, meta: meta! };
}

/** Aggregated per-underlying derivatives data (OI, OI change, funding). Paginated, 100/page. */
export async function getUnderlyings(maxPages = 3) {
  const all: S.Underlying[] = [];
  let meta: CGResponse<unknown>["meta"] | null = null;
  for (let page = 1; page <= maxPages; page++) {
    const res = await getValidated(
      "/derivatives/underlyings",
      S.UnderlyingsSchema,
      { page },
      120,
    );
    meta ??= res.meta;
    all.push(...res.data);
    if (res.data.length < 100) break;
  }
  return { data: all, meta: meta! };
}

export const getDerivativesExchanges = () =>
  getValidated(
    "/derivatives/exchanges",
    S.DerivativesExchangesSchema,
    { order: "open_interest_btc_desc", per_page: 50 },
    600,
  );

// ----------------------------------------------------------------- onchain
export interface MegafilterParams {
  networks?: string;
  dexes?: string;
  sort?: string;
  page?: number;
  fdv_usd_min?: number;
  fdv_usd_max?: number;
  reserve_in_usd_min?: number;
  reserve_in_usd_max?: number;
  h24_volume_usd_min?: number;
  h24_volume_usd_max?: number;
  pool_created_hour_min?: number;
  pool_created_hour_max?: number;
  tx_count_min?: number;
  tx_count_max?: number;
  tx_count_duration?: "5m" | "1h" | "6h" | "24h";
  buys_min?: number;
  buys_max?: number;
  buys_duration?: "5m" | "1h" | "6h" | "24h";
  sells_min?: number;
  sells_max?: number;
  sells_duration?: "5m" | "1h" | "6h" | "24h";
  price_change_percentage_min?: number;
  price_change_percentage_max?: number;
  price_change_percentage_duration?: "5m" | "1h" | "6h" | "24h";
  holder_count_min?: number;
  top_10_holders_percentage_max?: number;
  checks?: string; // no_honeypot,good_gt_score,on_coingecko,has_social
  include_unknown_honeypot_tokens?: boolean;
}

/** Parameter names verified against official docs (Analyst plan and above). */
export const megafilter = (p: MegafilterParams) =>
  getValidated(
    "/onchain/pools/megafilter",
    S.PoolListSchema,
    { ...(p as QueryParams), include: "base_token,quote_token,dex,network" },
    60,
  );

export const newPools = (network: string, page = 1) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/new_pools`,
    S.PoolListSchema,
    { page, include: "base_token,quote_token,dex" },
    60,
  );

export const trendingPools = (network: string, duration = "24h") =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/trending_pools`,
    S.PoolListSchema,
    { duration, include: "base_token,quote_token,dex" },
    120,
  );

export const topPools = (network: string, page = 1) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/pools`,
    S.PoolListSchema,
    { page, include: "base_token,quote_token,dex" },
    120,
  );

export const poolsMulti = (network: string, addresses: string[]) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/pools/multi/${addresses.map(encodeURIComponent).join(",")}`,
    S.PoolListSchema,
    { include: "base_token,quote_token,dex" },
    60,
  );

export const poolOhlcv = (
  network: string,
  pool: string,
  timeframe: "day" | "hour" = "day",
  limit = 30,
) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/pools/${encodeURIComponent(pool)}/ohlcv/${timeframe}`,
    S.OhlcvSchema,
    { limit, currency: "usd" },
    300,
  );

export const onchainToken = (network: string, address: string) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/tokens/${encodeURIComponent(address)}`,
    S.OnchainTokenSchema,
    undefined,
    60,
  );

export const tokenInfo = (network: string, address: string) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/tokens/${encodeURIComponent(address)}/info`,
    S.TokenInfoSchema,
    undefined,
    600,
  );

export const tokenPools = (network: string, address: string) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/tokens/${encodeURIComponent(address)}/pools`,
    S.PoolListSchema,
    { include: "base_token,quote_token,dex", sort: "h24_volume_usd_desc" },
    120,
  );

export const topHolders = (network: string, address: string) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/tokens/${encodeURIComponent(address)}/top_holders`,
    S.TopHoldersSchema,
    undefined,
    600,
  );

export const holdersChart = (network: string, address: string) =>
  getValidated(
    `/onchain/networks/${networkSegment(network)}/tokens/${encodeURIComponent(address)}/holders_chart`,
    S.HoldersChartSchema,
    { days: 30 },
    1800,
  );

export const onchainSearchPools = (query: string, network?: string) =>
  getValidated(
    "/onchain/search/pools",
    S.PoolListSchema,
    { query, network, include: "base_token,quote_token,dex" },
    300,
  );

// ------------------------------------------------------------------ wallet
export const walletBalances = (address: string, network = "solana") =>
  getValidated(
    `/onchain/wallets/${encodeURIComponent(address)}/balances`,
    S.WalletBalancesSchema,
    { networks: network, per_page: 50, sort: "value_usd_desc" },
    120,
  );

export const walletPnl = (address: string, network = "solana") =>
  getValidated(
    `/onchain/wallets/${encodeURIComponent(address)}/pnl`,
    S.WalletPnlSchema,
    { networks: network, per_page: 25 },
    300,
  );

// -------------------------------------------------------------------- misc
export const getKeyUsage = () =>
  getValidated("/key", S.KeyUsageSchema, undefined, 300);
