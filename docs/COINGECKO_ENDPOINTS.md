# CoinGecko endpoints used by TIDAL

Every market figure in TIDAL comes from one of the endpoints below. They are
called only from the server (`src/lib/coingecko/client.ts`) with the
`x-cg-pro-api-key` / `x-cg-demo-api-key` header. The key is never sent to the browser.

How the specs were checked: endpoint paths, parameters and response fields were
verified against CoinGecko's published API reference (saved locally during
development), then confirmed against the live API. Response shapes are
validated at runtime with Zod (`src/lib/coingecko/schemas.ts`), so an
unexpected change shows up as a clear error, never a silently wrong number.
The exact parameters sent for each call are in `src/lib/coingecko/endpoints.ts`.

| Endpoint | Used for | TIDAL features |
|---|---|---|
| `/key` | Plan, rate limit and remaining credits | Settings → System status |
| `/global` | Total market cap, volume, dominance | Dashboard, Ask TIDAL |
| `/search` | Coin and category lookup | Global search, Research, Founder, Ask TIDAL |
| `/search/trending` | Trending coins on CoinGecko | Dashboard |
| `/coins/markets` | Prices, market caps, volume, % changes | Dashboard, Research, Founder, Watchlist monitoring |
| `/coins/{id}` | Coin profile, links, supply, developer/community data | Research, Founder |
| `/coins/{id}/market_chart` | Historical price, market cap and volume | Research charts, returns, volatility, drawdown, comparisons |
| `/coins/{id}/tickers` | Exchange tickers incl. ±2% order-book depth and spread | Liquidity → CEX depth, Ask TIDAL |
| `/coins/categories` | Sector market cap, volume and 24h change | Dashboard sector moves, Research → sectors, Intelligence Feed |
| `/derivatives` | Perpetual tickers per venue (funding, OI, basis, volume) | Perp Intelligence, Intelligence Feed |
| `/derivatives/underlyings` | Aggregated OI and funding per underlying | Perp Intelligence, Watchlist monitoring |
| `/derivatives/exchanges` | Derivatives venue OI and volume | Perp Intelligence |
| `/onchain/networks/{network}/trending_pools` | Trending DEX pools | Memecoin Radar, Intelligence Feed |
| `/onchain/networks/{network}/new_pools` | Newly created DEX pools | Memecoin Radar |
| `/onchain/networks/{network}/pools` | Top pools per network | Liquidity → stress monitor |
| `/onchain/networks/{network}/pools/multi/{addresses}` | Batch pool data | Liquidity → pool comparison, Watchlist monitoring |
| `/onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe}` | Pool OHLCV candles | Token report charts |
| `/onchain/pools/megafilter` | Filtered pool discovery (liquidity, volume, FDV, age, holders, security checks) | Memecoin Radar → Discover |
| `/onchain/search/pools` | Pool search by name, symbol or address | Global search (addresses) |
| `/onchain/networks/{network}/tokens/{address}` | Onchain token price, FDV, reserves | Token report, Founder (onchain mode), Watchlist monitoring |
| `/onchain/networks/{network}/tokens/{address}/info` | Token metadata, GT score, holder distribution, mint/freeze authority | Token report risk assessment |
| `/onchain/networks/{network}/tokens/{address}/pools` | All pools for a token | Token report liquidity |
| `/onchain/networks/{network}/tokens/{address}/top_holders` | Largest holders | Token report ownership |
| `/onchain/networks/{network}/tokens/{address}/holders_chart` | Holder count history | Token report ownership chart |
| `/onchain/wallets/{address}/balances` | Wallet token balances (read-only) | Connected Wallets |
| `/onchain/wallets/{address}/pnl` | Wallet PnL, where available | Connected Wallets |

## What TIDAL does **not** claim

- **Liquidations:** none of these endpoints report liquidation levels or
  events, so TIDAL never shows them.
- **Long/short positioning:** open interest is total open contracts. TIDAL
  never presents it as a long-vs-short split.
- **Executable depth on DEXs:** pool reserves (`reserve_in_usd`) are total pool
  liquidity, not order-book depth. TIDAL estimates DEX price impact from
  constant-product maths and labels it as an estimate. Only `/coins/{id}/tickers`
  provides ±2% order-book depth, and only for centralised exchanges.
- **Security:** when a check is unavailable for a network (for example, the
  honeypot check on Solana), TIDAL shows it as unavailable rather than passed.
  Passing checks never means a token is safe.

## Rate limits and caching

Responses are cached in memory per endpoint and parameter set (TTL between
60 s and 30 min, depending on how fast the data changes). Identical in-flight
requests are de-duplicated, and concurrency is capped by
`COINGECKO_MAX_CONCURRENCY`. A `429` response honours `Retry-After`. Errors map to
specific messages: invalid key, plan mismatch, rate limited, unavailable
endpoint, network error.
