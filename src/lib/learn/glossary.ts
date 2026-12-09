/**
 * Plain-language glossary used for contextual tooltips across TIDAL and the
 * Crypto Glossary page. `guide` links to the full Learning Centre guide.
 */
export interface GlossaryEntry {
  term: string;
  short: string;
  guide?: string;
}

export const GLOSSARY: Record<string, GlossaryEntry> = {
  market_cap: {
    term: "Market capitalisation",
    short:
      "Price × circulating supply. A rough measure of how much the market values the coins currently in circulation.",
    guide: "market-capitalisation",
  },
  fdv: {
    term: "Fully diluted valuation (FDV)",
    short:
      "Price × maximum (or total) supply. What the project would be valued at if every token that can exist were in circulation.",
    guide: "fdv",
  },
  volume: {
    term: "Trading volume",
    short:
      "The total value traded over a period (usually 24 hours). Higher volume means more trading activity, not necessarily more buyers than sellers.",
    guide: "liquidity",
  },
  total_mcap: {
    term: "Total crypto market cap",
    short:
      "The combined market capitalisation of all cryptocurrencies tracked by CoinGecko.",
    guide: "market-capitalisation",
  },
  dominance: {
    term: "Dominance",
    short:
      "An asset's share of total crypto market cap. Rising BTC dominance often means capital is concentrating in Bitcoin relative to other coins.",
  },
  open_interest: {
    term: "Open interest (OI)",
    short:
      "The total value of futures contracts that are currently open. Every contract has a long and a short side, so OI shows how much exposure exists — not which direction it favours.",
    guide: "open-interest",
  },
  oi_change: {
    term: "Open-interest change",
    short:
      "How much open interest grew or shrank. Rising OI means new contracts are being opened; falling OI means contracts are being closed.",
    guide: "open-interest",
  },
  funding_rate: {
    term: "Funding rate",
    short:
      "A periodic payment between long and short perpetual-futures holders that keeps perpetual prices near the spot price. Positive: longs pay shorts. Negative: shorts pay longs.",
    guide: "funding-rates",
  },
  basis: {
    term: "Basis",
    short:
      "The percentage difference between a futures contract's price and the underlying index (spot) price.",
    guide: "futures-basis",
  },
  spread: {
    term: "Bid-ask spread",
    short:
      "The gap between the best price to buy and the best price to sell. A wider spread makes trading more expensive.",
    guide: "market-depth",
  },
  perpetual: {
    term: "Perpetual futures",
    short:
      "Futures contracts with no expiry date, kept close to spot price through funding payments.",
    guide: "perpetual-futures",
  },
  leverage: {
    term: "Leverage",
    short:
      "Using borrowed funds to take a larger position than your capital alone allows. It magnifies gains and losses.",
    guide: "leverage",
  },
  liquidity: {
    term: "Liquidity",
    short:
      "How easily an asset can be bought or sold without moving its price much.",
    guide: "liquidity",
  },
  depth: {
    term: "Market depth (±2%)",
    short:
      "How much money it would take to move an order book's price up or down by 2%. More depth means large orders move price less.",
    guide: "market-depth",
  },
  slippage: {
    term: "Slippage",
    short:
      "The difference between the price you expected and the price you actually got, usually because your trade moved the market.",
    guide: "slippage",
  },
  reserves: {
    term: "Pool reserves",
    short:
      "The value of tokens held in a decentralised-exchange liquidity pool. This is not the same as how much you can trade without moving the price.",
    guide: "liquidity-pools",
  },
  pool: {
    term: "Liquidity pool",
    short:
      "A smart contract holding two tokens that people can swap between. Prices are set by a formula based on the pool's balances.",
    guide: "liquidity-pools",
  },
  volume_to_reserve: {
    term: "Volume / reserves",
    short:
      "How many times a pool's reserves were traded in 24 hours. Very high values mean activity is large compared with the liquidity available.",
    guide: "liquidity-pools",
  },
  holders: {
    term: "Token holders",
    short:
      "The number of wallet addresses holding a token. One person can control many wallets, and exchanges hold tokens for many users in one wallet.",
    guide: "token-holders",
  },
  top10: {
    term: "Top-10 holder concentration",
    short:
      "The share of supply held by the 10 largest wallets. High concentration means a few wallets could move the price significantly.",
    guide: "holder-concentration",
  },
  mint_authority: {
    term: "Mint authority",
    short:
      "On Solana, an account that can create new tokens. If it still exists, supply can be increased.",
    guide: "onchain-security-checks",
  },
  freeze_authority: {
    term: "Freeze authority",
    short:
      "On Solana, an account that can freeze token accounts so holders cannot transfer.",
    guide: "onchain-security-checks",
  },
  honeypot: {
    term: "Honeypot",
    short: "A token designed so it can be bought but not sold.",
    guide: "onchain-security-checks",
  },
  gt_score: {
    term: "GeckoTerminal score",
    short:
      "CoinGecko's 0–100 composite of pool, transaction, creation, info and holder factors. It is a data-quality signal, not an audit.",
    guide: "onchain-security-checks",
  },
  memecoin: {
    term: "Memecoin",
    short:
      "A token driven mainly by community attention and culture rather than a product or cash flows.",
    guide: "memecoins",
  },
  volatility: {
    term: "Volatility",
    short:
      "How much the price moves around. Shown here as annualised standard deviation of returns.",
  },
  drawdown: {
    term: "Maximum drawdown",
    short: "The largest fall from a peak to a later low within the period.",
  },
  turnover: {
    term: "Turnover",
    short:
      "Trading volume divided by market cap (or open interest). Shows how actively an asset is traded relative to its size.",
  },
  confidence: {
    term: "Confidence",
    short:
      "How strong the evidence behind an observation is — based on data completeness, number of sources, agreement between venues and freshness. It is NOT a prediction of price movement.",
  },
  severity: {
    term: "Severity",
    short:
      "How unusual the detected condition is relative to the rule's threshold. High severity does not mean price will move in a particular direction.",
  },
  divergence: {
    term: "Positioning divergence",
    short:
      "When price and open interest move in opposite directions, which can reveal whether a move is driven by new positions or by positions closing.",
    guide: "market-divergence",
  },
  hhi: {
    term: "HHI (concentration index)",
    short:
      "Herfindahl–Hirschman Index: sum of squared market shares (0–10,000). Above 2,500 is considered highly concentrated.",
  },
  breadth: {
    term: "Market breadth",
    short:
      "The share of assets in a group that went up. Broad moves (many assets) differ from narrow moves driven by a few large assets.",
  },
  relative_performance: {
    term: "Relative performance",
    short:
      "An asset's return minus a benchmark's return over the same period, in percentage points.",
  },
  fear_greed: {
    term: "Fear & Greed index",
    short:
      "A sentiment index reported by CoinGecko (0 = extreme fear, 100 = extreme greed).",
  },
  price_impact: {
    term: "Estimated price impact",
    short:
      "A rough estimate of how much a trade of a given size would move a constant-product pool's price. Real impact depends on the pool type and routing.",
  },
};

export function glossary(key: string): GlossaryEntry | undefined {
  return GLOSSARY[key];
}
