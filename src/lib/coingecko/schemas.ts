import { z } from "zod";

/**
 * Response validation schemas. Built from live responses observed on the
 * configured plan (see docs/COINGECKO_ENDPOINTS.md). Schemas are "loose":
 * they validate the fields TIDAL depends on and let unknown fields through,
 * so additive API changes do not break the app.
 */

const num = z.number().nullable().optional();
const numish = z.union([z.number(), z.string()]).nullable().optional();
const str = z.string().nullable().optional();

export const GlobalSchema = z.looseObject({
  data: z.looseObject({
    active_cryptocurrencies: num,
    markets: num,
    total_market_cap: z.record(z.string(), z.number()),
    total_volume: z.record(z.string(), z.number()),
    market_cap_percentage: z.record(z.string(), z.number()),
    market_cap_change_percentage_24h_usd: num,
    volume_change_percentage_24h_usd: num,
    updated_at: num,
  }),
});

export const TrendingSchema = z.looseObject({
  coins: z.array(
    z.looseObject({
      item: z.looseObject({
        id: z.string(),
        name: z.string(),
        symbol: z.string(),
        market_cap_rank: num,
        thumb: str,
        small: str,
        score: num,
        data: z
          .looseObject({
            price: num,
            price_change_percentage_24h: z
              .record(z.string(), z.number())
              .optional(),
            market_cap: str,
            total_volume: str,
          })
          .optional(),
      }),
    }),
  ),
  categories: z
    .array(
      z.looseObject({
        id: z.number(),
        name: z.string(),
        slug: str,
        coins_count: numish,
        market_cap_1h_change: num,
        data: z
          .looseObject({
            market_cap: num,
            total_volume: num,
            market_cap_change_percentage_24h: z
              .record(z.string(), z.number())
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

export const CategorySchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  market_cap: num,
  market_cap_change_24h: num,
  volume_24h: num,
  top_3_coins_id: z.array(z.string()).optional(),
  top_3_coins: z.array(z.string()).optional(),
  updated_at: str,
});
export const CategoriesSchema = z.array(CategorySchema);

export const MarketCoinSchema = z.looseObject({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  image: str,
  current_price: num,
  market_cap: num,
  market_cap_rank: num,
  fully_diluted_valuation: num,
  total_volume: num,
  high_24h: num,
  low_24h: num,
  price_change_percentage_24h: num,
  market_cap_change_percentage_24h: num,
  circulating_supply: num,
  total_supply: num,
  max_supply: num,
  ath: num,
  ath_change_percentage: num,
  last_updated: str,
  price_change_percentage_1h_in_currency: num,
  price_change_percentage_24h_in_currency: num,
  price_change_percentage_7d_in_currency: num,
  price_change_percentage_30d_in_currency: num,
  price_change_percentage_1y_in_currency: num,
});
export const MarketsSchema = z.array(MarketCoinSchema);
export type MarketCoin = z.infer<typeof MarketCoinSchema>;

export const CoinDetailSchema = z.looseObject({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  asset_platform_id: str,
  platforms: z.record(z.string(), z.string().nullable()).optional(),
  categories: z.array(z.string().nullable()).optional(),
  description: z.looseObject({ en: str }).optional(),
  links: z.looseObject({}).optional(),
  image: z.looseObject({ small: str, large: str, thumb: str }).optional(),
  genesis_date: str,
  market_cap_rank: num,
  market_data: z
    .looseObject({
      current_price: z.record(z.string(), z.number().nullable()).optional(),
      market_cap: z.record(z.string(), z.number().nullable()).optional(),
      total_volume: z.record(z.string(), z.number().nullable()).optional(),
      fully_diluted_valuation: z
        .record(z.string(), z.number().nullable())
        .optional(),
      price_change_percentage_24h: num,
      price_change_percentage_7d: num,
      price_change_percentage_30d: num,
      price_change_percentage_1y: num,
      total_value_locked: z.unknown().optional(),
      circulating_supply: num,
      total_supply: num,
      max_supply: num,
    })
    .optional(),
  last_updated: str,
});
export type CoinDetail = z.infer<typeof CoinDetailSchema>;

export const MarketChartSchema = z.looseObject({
  prices: z.array(z.tuple([z.number(), z.number().nullable()])),
  market_caps: z.array(z.tuple([z.number(), z.number().nullable()])),
  total_volumes: z.array(z.tuple([z.number(), z.number().nullable()])),
});
export type MarketChart = z.infer<typeof MarketChartSchema>;

export const SearchSchema = z.looseObject({
  coins: z.array(
    z.looseObject({
      id: z.string(),
      name: z.string(),
      symbol: z.string(),
      market_cap_rank: num,
      thumb: str,
    }),
  ),
  categories: z
    .array(
      z.looseObject({
        id: z.union([z.string(), z.number()]),
        name: z.string(),
      }),
    )
    .optional(),
});

export const DerivativeTickerSchema = z.looseObject({
  market: z.string(),
  symbol: z.string(),
  index_id: str,
  coin_id: str,
  exchange_id: str,
  price: numish,
  price_percentage_change_24h: num,
  contract_type: str,
  index: num,
  basis: num,
  spread: num,
  funding_rate: num,
  open_interest: num,
  volume_24h: num,
  last_traded_at: num,
  expired_at: numish,
});
export const DerivativesSchema = z.array(DerivativeTickerSchema);
export type DerivativeTicker = z.infer<typeof DerivativeTickerSchema>;

export const UnderlyingSchema = z.looseObject({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  underlying_type: str,
  current_price: num,
  price_change_percentage_24h: num,
  open_interest: num,
  open_interest_change_percentage_1h: num,
  open_interest_change_percentage_24h: num,
  funding_rate: num,
  total_volume: num,
});
export const UnderlyingsSchema = z.array(UnderlyingSchema);
export type Underlying = z.infer<typeof UnderlyingSchema>;

export const DerivativesExchangeSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  open_interest_btc: num,
  trade_volume_24h_btc: numish,
  number_of_perpetual_pairs: num,
  number_of_futures_pairs: num,
  image: str,
  year_established: num,
  country: str,
  url: str,
});
export const DerivativesExchangesSchema = z.array(DerivativesExchangeSchema);

export const CoinTickersSchema = z.looseObject({
  name: z.string().optional(),
  tickers: z.array(
    z.looseObject({
      base: z.string(),
      target: z.string(),
      market: z.looseObject({ name: z.string(), identifier: z.string() }),
      last: num,
      volume: num,
      cost_to_move_up_usd: num,
      cost_to_move_down_usd: num,
      converted_last: z.record(z.string(), z.number().nullable()).optional(),
      converted_volume: z.record(z.string(), z.number().nullable()).optional(),
      trust_score: str,
      bid_ask_spread_percentage: num,
      timestamp: str,
      last_traded_at: str,
      is_anomaly: z.boolean().optional(),
      is_stale: z.boolean().optional(),
      coin_id: str,
      target_coin_id: str,
    }),
  ),
});
export type CoinTicker = z.infer<typeof CoinTickersSchema>["tickers"][number];

// ---------------------------------------------------------------- onchain
const windowed = <T extends z.ZodTypeAny>(t: T) =>
  z.looseObject({
    m5: t.optional(),
    m15: t.optional(),
    m30: t.optional(),
    h1: t.optional(),
    h6: t.optional(),
    h24: t.optional(),
  });

const TxWindow = z.looseObject({
  buys: num,
  sells: num,
  buyers: num,
  sellers: num,
  unique_traders: num,
});

export const PoolSchema = z.looseObject({
  id: z.string(),
  type: z.string(),
  attributes: z.looseObject({
    address: z.string(),
    name: z.string(),
    pool_name: str,
    pool_fee_percentage: numish,
    pool_created_at: str,
    base_token_price_usd: numish,
    quote_token_price_usd: numish,
    fdv_usd: numish,
    market_cap_usd: numish,
    reserve_in_usd: numish,
    locked_liquidity_percentage: numish,
    price_change_percentage: windowed(numish).optional(),
    transactions: windowed(TxWindow).optional(),
    volume_usd: windowed(numish).optional(),
  }),
  relationships: z
    .looseObject({
      base_token: z
        .looseObject({ data: z.looseObject({ id: z.string() }).nullable() })
        .optional(),
      quote_token: z
        .looseObject({ data: z.looseObject({ id: z.string() }).nullable() })
        .optional(),
      network: z
        .looseObject({ data: z.looseObject({ id: z.string() }).nullable() })
        .optional(),
      dex: z
        .looseObject({ data: z.looseObject({ id: z.string() }).nullable() })
        .optional(),
    })
    .optional(),
});
export type Pool = z.infer<typeof PoolSchema>;

export const IncludedSchema = z.looseObject({
  id: z.string(),
  type: z.string(),
  attributes: z.looseObject({
    name: str,
    symbol: str,
    address: str,
    image_url: str,
  }),
});

export const PoolListSchema = z.looseObject({
  data: z.array(PoolSchema),
  included: z.array(IncludedSchema).optional(),
});

export const OnchainTokenSchema = z.looseObject({
  data: z.looseObject({
    id: z.string(),
    attributes: z.looseObject({
      address: z.string(),
      name: str,
      symbol: str,
      decimals: num,
      image_url: str,
      coingecko_coin_id: str,
      total_supply: numish,
      normalized_total_supply: numish,
      price_usd: numish,
      fdv_usd: numish,
      total_reserve_in_usd: numish,
      volume_usd: windowed(numish).optional(),
      market_cap_usd: numish,
    }),
    relationships: z.looseObject({}).optional(),
  }),
});

export const TokenInfoSchema = z.looseObject({
  data: z.looseObject({
    id: z.string(),
    attributes: z.looseObject({
      address: z.string(),
      name: str,
      symbol: str,
      decimals: num,
      image_url: str,
      coingecko_coin_id: str,
      websites: z.array(z.string()).nullable().optional(),
      discord_url: str,
      telegram_handle: str,
      twitter_handle: str,
      description: str,
      gt_score: num,
      gt_score_details: z
        .looseObject({
          pool: num,
          transaction: num,
          creation: num,
          info: num,
          holders: num,
        })
        .nullable()
        .optional(),
      gt_verified: z.boolean().nullable().optional(),
      categories: z.array(z.string()).nullable().optional(),
      holders: z
        .looseObject({
          count: num,
          distribution_percentage: z
            .record(z.string(), numish)
            .nullable()
            .optional(),
          last_updated: str,
        })
        .nullable()
        .optional(),
      mint_authority: str,
      freeze_authority: str,
      is_honeypot: z.union([z.string(), z.boolean()]).nullable().optional(),
    }),
  }),
});

export const TopHoldersSchema = z.looseObject({
  data: z.looseObject({
    attributes: z.looseObject({
      last_updated_at: str,
      holders: z.array(
        z.looseObject({
          rank: num,
          address: z.string(),
          label: str,
          amount: numish,
          percentage: numish,
          value: numish,
        }),
      ),
    }),
  }),
});

export const HoldersChartSchema = z.looseObject({
  data: z.looseObject({
    attributes: z.looseObject({
      token_holders_list: z.array(
        z.tuple([z.string(), z.union([z.string(), z.number()])]),
      ),
    }),
  }),
});

export const OhlcvSchema = z.looseObject({
  data: z.looseObject({
    attributes: z.looseObject({ ohlcv_list: z.array(z.array(z.number())) }),
  }),
});

export const WalletBalancesSchema = z.looseObject({
  data: z.looseObject({
    attributes: z.looseObject({
      wallet_address: z.string(),
      total_value_usd: numish,
      total_holdings: num,
      balances: z.array(
        z.looseObject({
          network: z.string(),
          address: z.string(),
          token_type: str,
          name: str,
          symbol: str,
          decimals: num,
          coingecko_coin_id: str,
          balance: numish,
          balance_raw: numish,
          price_usd: numish,
          value_usd: numish,
          h24_price_change_percentage: numish,
          total_reserve_in_usd: numish,
        }),
      ),
    }),
  }),
});

export const WalletPnlSchema = z.looseObject({
  data: z.looseObject({
    attributes: z.looseObject({
      wallet_address: z.string(),
      total_realized_pnl_usd: numish,
      total_unrealized_pnl_usd: numish,
      total_tokens: num,
      token_stats: z.array(z.looseObject({})).optional(),
    }),
  }),
});

export const KeyUsageSchema = z.looseObject({
  plan: str,
  rate_limit_request_per_minute: num,
  monthly_call_credit: num,
  current_total_monthly_calls: num,
  current_remaining_monthly_calls: num,
});
