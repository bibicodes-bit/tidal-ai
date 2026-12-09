/**
 * Learning Centre guides. Each follows the same six-part structure:
 * definition → example → why it matters → how to interpret → common
 * mistakes → related TIDAL features.
 */
export interface Guide {
  slug: string;
  title: string;
  track: "beginner" | "trading";
  minutes: number;
  definition: string;
  example: string;
  whyItMatters: string;
  howToInterpret: string[];
  commonMistakes: string[];
  related: { label: string; href: string }[];
}

export const GUIDES: Guide[] = [
  {
    slug: "what-is-cryptocurrency",
    title: "What is cryptocurrency?",
    track: "beginner",
    minutes: 3,
    definition:
      "A cryptocurrency is a digital asset recorded on a blockchain — a shared ledger maintained by many computers rather than a single company. Ownership is controlled by private keys: whoever holds the key can move the asset.",
    example:
      "When you send 1 SOL to a friend, the Solana network records that transfer on its ledger. No bank approves it; network validators confirm it according to the protocol's rules.",
    whyItMatters:
      "Because crypto markets trade 24/7 across hundreds of venues, prices, liquidity and positioning can change quickly. TIDAL exists to help you understand those changes using data rather than headlines.",
    howToInterpret: [
      "Treat each coin or token as its own market with its own supply, holders and liquidity.",
      "Prices you see are aggregates across many exchanges; individual venues can differ.",
      "Large, established assets (BTC, ETH, SOL) usually have deeper liquidity than small tokens.",
    ],
    commonMistakes: [
      "Assuming a low price per token means the asset is 'cheap' — supply matters (see market cap and FDV).",
      "Sharing a seed phrase or private key. No legitimate app — including TIDAL — will ever ask for it.",
    ],
    related: [
      { label: "Dashboard", href: "/" },
      {
        label: "What is market capitalisation?",
        href: "/learn/market-capitalisation",
      },
    ],
  },
  {
    slug: "perpetual-futures",
    title: "What are perpetual futures?",
    track: "trading",
    minutes: 4,
    definition:
      "A perpetual future ('perp') is a derivatives contract that tracks an asset's price but never expires. Traders can go long (benefit if price rises) or short (benefit if price falls), usually with leverage.",
    example:
      "A trader opens a $10,000 long BTC perp with $1,000 of collateral (10× leverage). If BTC rises 2%, the position gains about $200 — 20% on the collateral. If BTC falls 2%, it loses about $200.",
    whyItMatters:
      "Perpetuals are where most crypto trading volume happens. Their open interest, funding and basis reveal how much leveraged exposure exists and how costly it is to hold.",
    howToInterpret: [
      "Perps stay close to spot through funding payments between longs and shorts.",
      "Derivatives volume often exceeds spot volume many times over — compare the two to see whether moves are spot-led or derivatives-led.",
      "Every perp position has a counterparty: for every long there is a short of equal size.",
    ],
    commonMistakes: [
      "Treating rising derivatives volume as 'buying'. Volume counts both sides of every trade.",
      "Ignoring funding costs, which can accumulate significantly over days.",
    ],
    related: [
      { label: "Perp Intelligence", href: "/perps" },
      { label: "Funding rates", href: "/learn/funding-rates" },
      { label: "Open interest", href: "/learn/open-interest" },
    ],
  },
  {
    slug: "leverage",
    title: "What is leverage?",
    track: "trading",
    minutes: 3,
    definition:
      "Leverage means controlling a position larger than your own capital by borrowing the difference. It is expressed as a multiple, e.g. 5× means a $5,000 position on $1,000 of collateral.",
    example:
      "With 5× leverage, a 10% price move against you loses 50% of your collateral. A 20% move against you can wipe it out entirely, and the exchange may close the position automatically.",
    whyItMatters:
      "High aggregate leverage makes markets fragile: when prices move sharply, forced position closures can accelerate the move. Open interest and funding help you gauge how much leveraged exposure is in the market.",
    howToInterpret: [
      "Rising open interest during a rally means more exposure is being added — potentially more leverage.",
      "Extreme funding rates suggest one side is paying heavily to keep leveraged positions open.",
      "TIDAL does not have liquidation data and will never claim to know where liquidations sit.",
    ],
    commonMistakes: [
      "Assuming leverage only magnifies gains.",
      "Inferring precise liquidation levels from open interest — that requires position-level data CoinGecko does not provide.",
    ],
    related: [
      { label: "Perp Intelligence", href: "/perps" },
      { label: "Open interest", href: "/learn/open-interest" },
    ],
  },
  {
    slug: "open-interest",
    title: "What is open interest?",
    track: "trading",
    minutes: 4,
    definition:
      "Open interest (OI) is the total value of derivatives contracts that are currently open — not yet closed or settled. It rises when new contracts are created and falls when existing ones are closed.",
    example:
      "If Alice opens a new long and Bob opens a new short against her, OI rises by that contract's size. If Alice later closes her long by trading with Carol, who was closing a short, OI falls.",
    whyItMatters:
      "OI tells you how much exposure exists in a market. Combined with price changes, it helps distinguish moves driven by new positions from moves driven by positions closing.",
    howToInterpret: [
      "Rising OI + rising price: new exposure entering as price rises.",
      "Rising OI + falling price: new exposure entering as price falls — the data cannot tell you whether it is mostly longs or shorts.",
      "Falling OI + rising price: positions closing as price rises (consistent with, but not proof of, shorts covering).",
      "Falling OI + falling price: positions closing as price falls (de-leveraging).",
    ],
    commonMistakes: [
      "Reading OI as 'how many people are long'. Every contract has both a long and a short; OI cannot show direction.",
      "Comparing OI across venues without noticing that some quote in USD and others in coin terms (TIDAL normalises to USD where CoinGecko provides it).",
    ],
    related: [
      { label: "Positioning Divergence Detector", href: "/perps" },
      { label: "Interpreting divergence", href: "/learn/market-divergence" },
    ],
  },
  {
    slug: "funding-rates",
    title: "What are funding rates?",
    track: "trading",
    minutes: 4,
    definition:
      "Funding is a periodic payment between holders of long and short perpetual-futures positions. When the perp trades above the index (spot) price, funding is usually positive and longs pay shorts; when it trades below, funding is negative and shorts pay longs.",
    example:
      "A funding rate of 0.01% per 8 hours on a $100,000 long costs $10 per period, about $30 per day, or roughly 11% per year if it stayed constant.",
    whyItMatters:
      "Funding shows how much traders are paying to hold positions in one direction. Persistently extreme funding can signal crowded positioning and makes holding that side expensive.",
    howToInterpret: [
      "Near zero: balanced demand for longs and shorts at current prices.",
      "Strongly positive: longs are paying a premium to keep positions open.",
      "Strongly negative: shorts are paying a premium.",
      "Venues can use different funding intervals (1h, 4h, 8h) — compare like with like.",
    ],
    commonMistakes: [
      "Treating positive funding as proof that 'most traders are long'. It reflects price pressure on the perp relative to the index, not the number of positions.",
      "Annualising a single funding print as if it will persist.",
    ],
    related: [
      { label: "Perp Intelligence", href: "/perps" },
      { label: "Futures basis", href: "/learn/futures-basis" },
    ],
  },
  {
    slug: "futures-basis",
    title: "What is futures basis?",
    track: "trading",
    minutes: 3,
    definition:
      "Basis is the difference between a futures contract's price and the spot (index) price, usually expressed as a percentage.",
    example:
      "If BTC spot is $50,000 and the perp trades at $50,050, the basis is +0.1%. If the perp trades at $49,950, the basis is −0.1%.",
    whyItMatters:
      "Basis shows whether derivatives traders are willing to pay a premium (positive basis) or demand a discount (negative basis) relative to spot.",
    howToInterpret: [
      "Positive basis on perps tends to coincide with positive funding.",
      "Dated futures normally carry a basis reflecting time to expiry and interest rates.",
      "Sudden basis swings can indicate stress or dislocations on specific venues.",
    ],
    commonMistakes: [
      "Comparing perp basis with dated-futures basis directly.",
      "Ignoring that index construction differs between exchanges.",
    ],
    related: [{ label: "Perp Intelligence", href: "/perps" }],
  },
  {
    slug: "liquidity",
    title: "What is liquidity?",
    track: "beginner",
    minutes: 3,
    definition:
      "Liquidity is how easily you can buy or sell an asset without significantly moving its price.",
    example:
      "Selling $10,000 of BTC on a major exchange barely moves the price. Selling $10,000 of a new memecoin with $30,000 in its pool could move the price by 15% or more.",
    whyItMatters:
      "Liquidity determines your real trading cost. Displayed prices are only achievable for small trades if liquidity is thin.",
    howToInterpret: [
      "On centralised exchanges, look at order-book depth (±2%) and bid-ask spread.",
      "On decentralised exchanges, look at pool reserves and how actively they are traded.",
      "Compare liquidity with trading volume: heavy trading on thin liquidity means larger price swings.",
    ],
    commonMistakes: [
      "Assuming high trading volume means high liquidity.",
      "Treating total pool reserves as the amount you can trade at the displayed price.",
    ],
    related: [
      { label: "Liquidity Intelligence", href: "/liquidity" },
      { label: "Slippage", href: "/learn/slippage" },
    ],
  },
  {
    slug: "slippage",
    title: "What is slippage?",
    track: "beginner",
    minutes: 3,
    definition:
      "Slippage is the difference between the price you expected when placing a trade and the price at which it actually executed.",
    example:
      "You try to buy a token shown at $1.00, but your order is large relative to the pool, so you end up paying an average of $1.06 — 6% slippage.",
    whyItMatters:
      "Slippage is a hidden trading cost. On thin markets it can be larger than any fee.",
    howToInterpret: [
      "Smaller pools and thinner order books mean more slippage for the same trade size.",
      "TIDAL's price-impact figures for pools are estimates for constant-product pools; concentrated-liquidity pools can behave differently.",
    ],
    commonMistakes: [
      "Setting very high slippage tolerance on unfamiliar tokens.",
      "Ignoring that volatile markets can increase slippage between quote and execution.",
    ],
    related: [{ label: "Liquidity comparison", href: "/liquidity" }],
  },
  {
    slug: "market-depth",
    title: "What is market depth?",
    track: "trading",
    minutes: 3,
    definition:
      "Market depth describes how many buy and sell orders sit near the current price in an order book. TIDAL uses CoinGecko's ±2% depth: the USD amount needed to move the price up or down by 2%.",
    example:
      "If +2% depth is $5M on a venue, a market buy of about $5M would push the price up roughly 2% on that venue.",
    whyItMatters:
      "Depth is a direct measure of how much size a market can absorb, which matters for anyone placing large orders or providing liquidity.",
    howToInterpret: [
      "Compare +2% and −2% depth: imbalance shows which side has more resting liquidity.",
      "Narrow spreads with low depth can still produce large slippage for big orders.",
      "Depth changes quickly — it is a snapshot, not a guarantee.",
    ],
    commonMistakes: [
      "Confusing order-book depth with DEX pool reserves.",
      "Assuming depth on one venue represents the whole market.",
    ],
    related: [{ label: "Exchange liquidity", href: "/liquidity" }],
  },
  {
    slug: "fdv",
    title: "What is FDV?",
    track: "beginner",
    minutes: 3,
    definition:
      "Fully diluted valuation (FDV) is the token price multiplied by its maximum or total supply — what the project would be worth if every token were in circulation.",
    example:
      "A token priced at $1 with 100M circulating and 1B total supply has a $100M market cap but a $1B FDV.",
    whyItMatters:
      "A large gap between market cap and FDV means many tokens may still enter circulation (unlocks, emissions), which can add selling pressure.",
    howToInterpret: [
      "Market cap ÷ FDV close to 1: most supply already circulates.",
      "Low ratio: significant future supply — check unlock schedules from the project directly.",
      "For new onchain tokens, CoinGecko often shows FDV but not market cap because circulating supply is unverified.",
    ],
    commonMistakes: [
      "Comparing a project's FDV with another's market cap.",
      "Ignoring FDV relative to available liquidity.",
    ],
    related: [
      { label: "Memecoin Radar", href: "/memecoins" },
      { label: "Market capitalisation", href: "/learn/market-capitalisation" },
    ],
  },
  {
    slug: "market-capitalisation",
    title: "What is market capitalisation?",
    track: "beginner",
    minutes: 3,
    definition:
      "Market capitalisation is price multiplied by circulating supply. It is the most common way to compare the size of crypto assets.",
    example: "If 500M tokens circulate at $2 each, the market cap is $1B.",
    whyItMatters:
      "Market cap gives context: a 10% move in a $1T asset involves far more capital than a 10% move in a $10M asset.",
    howToInterpret: [
      "Use market cap, not price per token, to compare assets.",
      "Market cap changes when price changes and when circulating supply changes.",
      "Category market caps are dominated by their largest members — check concentration.",
    ],
    commonMistakes: [
      "Assuming market cap equals the money invested.",
      "Treating unverified circulating supply as reliable.",
    ],
    related: [
      { label: "Dashboard", href: "/" },
      { label: "Market Research", href: "/research" },
    ],
  },
  {
    slug: "liquidity-pools",
    title: "What are liquidity pools?",
    track: "beginner",
    minutes: 4,
    definition:
      "A liquidity pool is a smart contract holding two tokens (e.g. BONK and SOL). Traders swap against the pool, and a formula sets the price based on the pool's balances. Liquidity providers deposit tokens and earn fees.",
    example:
      "In a constant-product pool holding $100K of each token, buying $10K of one side moves the price roughly 10%; buying $1K moves it about 1%.",
    whyItMatters:
      "Most new tokens — especially memecoins — trade only in pools, so pool size and health determine how easily you can enter or exit.",
    howToInterpret: [
      "Reserves (USD) are the value held in the pool — not the amount you can trade at the displayed price.",
      "Concentrated-liquidity pools place liquidity in price ranges, so effective depth can be higher or lower than reserves suggest.",
      "High volume relative to reserves means the pool's price is being pushed around a lot.",
    ],
    commonMistakes: [
      "Equating pool reserves with order-book depth.",
      "Ignoring that liquidity providers can withdraw at any time unless liquidity is locked.",
    ],
    related: [
      { label: "Liquidity Stress Monitor", href: "/liquidity" },
      { label: "Memecoin Radar", href: "/memecoins" },
    ],
  },
  {
    slug: "token-holders",
    title: "What are token holders?",
    track: "beginner",
    minutes: 3,
    definition:
      "Token holders are the wallet addresses that hold a token. CoinGecko reports holder counts and the share of supply held by the largest wallets for many onchain tokens.",
    example:
      "A token with 50,000 holders where the top 10 hold 15% is more widely distributed than one with 300 holders where the top 10 hold 70%.",
    whyItMatters:
      "Distribution affects how vulnerable a token is to large sales and how organic its community is.",
    howToInterpret: [
      "Holder count is an address count, not a person count.",
      "Some top holders are liquidity pools, exchanges or locked contracts — check labels.",
      "Holder growth over time can indicate expanding (or shrinking) participation.",
    ],
    commonMistakes: [
      "Assuming every address is a different person.",
      "Treating a pool contract in the top holders as a whale.",
    ],
    related: [{ label: "Token Investigation", href: "/memecoins" }],
  },
  {
    slug: "holder-concentration",
    title: "What is holder concentration?",
    track: "trading",
    minutes: 3,
    definition:
      "Holder concentration measures how much of the supply sits in a few wallets — commonly the top 10 holders' combined share.",
    example:
      "If the top 10 wallets hold 60% of supply, a decision by one or two of them to sell could overwhelm available liquidity.",
    whyItMatters:
      "High concentration increases the risk of sudden supply hitting the market and makes prices easier to influence.",
    howToInterpret: [
      "Below ~20%: relatively distributed. 30–50%: concentrated. Above 50%: highly concentrated (TIDAL's thresholds).",
      "Always check whether large holders are pools, exchanges, burn addresses or team vesting contracts.",
    ],
    commonMistakes: [
      "Ignoring concentration because the holder count is large.",
      "Assuming concentration is always malicious — treasuries and exchanges are common large holders.",
    ],
    related: [{ label: "Token Investigation Report", href: "/memecoins" }],
  },
  {
    slug: "memecoins",
    title: "What are memecoins?",
    track: "beginner",
    minutes: 3,
    definition:
      "Memecoins are tokens driven primarily by culture, community and attention rather than a product, protocol or revenue.",
    example:
      "Many Solana memecoins launch through launchpads, graduate to a DEX pool, and can rise or fall by large percentages within hours.",
    whyItMatters:
      "Memecoins are extremely volatile and often thinly traded. Understanding liquidity, holder distribution and security flags is essential before interacting with one.",
    howToInterpret: [
      "Check pool age, liquidity, top-holder concentration and mint/freeze authority before anything else.",
      "High volume can coexist with very thin liquidity.",
      "Passing security checks does not mean a token is safe.",
    ],
    commonMistakes: [
      "Buying based on volume alone.",
      "Assuming verified metadata means the project is trustworthy.",
    ],
    related: [
      { label: "Memecoin Radar", href: "/memecoins" },
      {
        label: "Onchain security checks",
        href: "/learn/onchain-security-checks",
      },
    ],
  },
  {
    slug: "onchain-security-checks",
    title: "What are onchain security checks?",
    track: "beginner",
    minutes: 4,
    definition:
      "Onchain security checks are automated tests on a token's contract and data: whether new tokens can be minted (mint authority), whether accounts can be frozen (freeze authority), whether the token behaves like a honeypot, and data-quality scores.",
    example:
      "A Solana token with an active mint authority could have its supply increased at any time, diluting existing holders.",
    whyItMatters:
      "These checks catch some common risks quickly. They are a starting point, not a verdict.",
    howToInterpret: [
      "'Renounced/none' authorities remove specific risks but not all.",
      "'Unknown' means the check could not be completed — not that it passed.",
      "The GeckoTerminal score summarises data quality; it is not a security audit.",
    ],
    commonMistakes: [
      "Concluding a token is safe because checks passed.",
      "Ignoring 'unknown' results.",
    ],
    related: [{ label: "Token Investigation Report", href: "/memecoins" }],
  },
  {
    slug: "market-divergence",
    title: "How to interpret market divergence",
    track: "trading",
    minutes: 5,
    definition:
      "Divergence is when two related measures move in different directions — most commonly price and open interest. TIDAL's Positioning Divergence Detector classifies every major underlying into one of four regimes.",
    example:
      "BTC rises 4% while open interest falls 6%. Contracts are being closed during the rally, consistent with existing positions being reduced rather than new exposure driving price.",
    whyItMatters:
      "Divergences help you understand what kind of activity is behind a price move — new exposure or position reduction — which affects how durable the move might be.",
    howToInterpret: [
      "Price ↑ OI ↑: new exposure entering alongside the rally.",
      "Price ↑ OI ↓: rally accompanied by position closing.",
      "Price ↓ OI ↑: new exposure entering during the decline; direction of that exposure is unknown.",
      "Price ↓ OI ↓: de-leveraging as positions close.",
      "Add funding and spot volume for context: spot-led moves differ from derivatives-led ones.",
    ],
    commonMistakes: [
      "Treating any regime as a trading signal on its own.",
      "Claiming to know whether longs or shorts are opening — the data cannot show that.",
    ],
    related: [
      { label: "Positioning Divergence Detector", href: "/perps" },
      { label: "Ask TIDAL", href: "/ask" },
    ],
  },
];

export function getGuide(slug: string) {
  return GUIDES.find((g) => g.slug === slug);
}
