import "server-only";
import { formatMetric } from "../format";
import type { Metric } from "../provenance";
import { searchAll } from "../services/research";
import { isEvmAddress, isSolanaAddress } from "../services/onchain";
import type { ToolResult } from "./tools";
import type { AskAnswer } from "./types";

/**
 * Deterministic intent router used when no LLM is configured (or the LLM
 * call fails). It maps the question to tools with keyword rules and builds
 * a templated answer purely from tool outputs — no generated text.
 */
export type Intent =
  | { kind: "token"; network: string; address: string }
  | { kind: "derivatives_asset"; coin: string }
  | { kind: "derivatives_overview" }
  | { kind: "liquidity"; coin: string }
  | { kind: "pool_stress" }
  | { kind: "compare"; coins: string[] }
  | { kind: "sector"; category: string }
  | { kind: "coin"; coin: string }
  | { kind: "feed" }
  | { kind: "market" };

const ALIASES: Record<string, string> = {
  btc: "bitcoin",
  bitcoin: "bitcoin",
  eth: "ethereum",
  ether: "ethereum",
  ethereum: "ethereum",
  sol: "solana",
  solana: "solana",
  bnb: "binancecoin",
  xrp: "ripple",
  ada: "cardano",
  doge: "dogecoin",
  dogecoin: "dogecoin",
  avax: "avalanche-2",
  link: "chainlink",
  dot: "polkadot",
  ton: "the-open-network",
  trx: "tron",
  sui: "sui",
  hype: "hyperliquid",
  bonk: "bonk",
  wif: "dogwifcoin",
  pepe: "pepe",
  jup: "jupiter-exchange-solana",
  near: "near",
  apt: "aptos",
  arb: "arbitrum",
  op: "optimism",
  ltc: "litecoin",
  uni: "uniswap",
  aave: "aave",
};

const STOP = new Set(
  "what why how is are the a an of to in on for and or vs versus compare with about is it its this that today now current market happening funding open interest oi perp perps perpetual liquidity depth spread pool pools sector category does do did show me tell explain between price prices rally drop dump pump trend trending risk risky token coin crypto".split(
    " ",
  ),
);

async function resolveCoins(q: string, max = 2): Promise<string[]> {
  const words = q
    .toLowerCase()
    .replace(/[^a-z0-9$\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^\$/, ""))
    .filter(Boolean);
  const found: string[] = [];
  for (const w of words)
    if (ALIASES[w] && !found.includes(ALIASES[w])) found.push(ALIASES[w]);
  if (found.length >= max) return found.slice(0, max);
  for (const w of words
    .filter((x) => x.length >= 3 && !STOP.has(x) && !ALIASES[x])
    .slice(0, 3)) {
    const r = await searchAll(w).catch(() => null);
    const hit = r?.coins.find(
      (c) =>
        c.symbol.toLowerCase() === w ||
        c.name.toLowerCase() === w ||
        c.id === w,
    );
    if (hit && !found.includes(hit.id)) found.push(hit.id);
    if (found.length >= max) break;
  }
  return found;
}

export async function detectIntent(question: string): Promise<Intent> {
  const q = question.trim();
  const addr = q
    .split(/\s+/)
    .find((w) => isSolanaAddress(w) || isEvmAddress(w));
  if (addr)
    return {
      kind: "token",
      network: isEvmAddress(addr)
        ? /\bbase\b/i.test(q)
          ? "base"
          : /\bbsc|bnb\b/i.test(q)
            ? "bsc"
            : /arbitrum/i.test(q)
              ? "arbitrum"
              : "eth"
        : "solana",
      address: addr,
    };

  const lower = q.toLowerCase();
  const isDeriv =
    /funding|open interest|\boi\b|perp|futures|derivativ|basis|leverag|positioning/.test(
      lower,
    );
  const isLiq = /liquidity|depth|spread|slippage|order ?book/.test(lower);
  const isPool = /pool|dex|stress/.test(lower);
  const isCompare = /\bvs\.?\b|versus|compare|comparison|against/.test(lower);
  const isSector =
    /sector|category|narrative|memecoins?\b|meme coins?|\bai coins|layer[- ]?1|layer[- ]?2|defi/.test(
      lower,
    );
  const isFeed =
    /what('?s| is) happening|unusual|anomal|signals?|observations?|alerts?|notable/.test(
      lower,
    );

  const coins = await resolveCoins(q, isCompare ? 4 : 1);
  if (isCompare && coins.length >= 2) return { kind: "compare", coins };
  if (isDeriv)
    return coins[0]
      ? { kind: "derivatives_asset", coin: coins[0] }
      : { kind: "derivatives_overview" };
  if (isLiq && coins[0]) return { kind: "liquidity", coin: coins[0] };
  if (isPool) return { kind: "pool_stress" };
  if (isSector) {
    const cat = /meme/.test(lower)
      ? "meme-token"
      : /\bai\b/.test(lower)
        ? "artificial-intelligence"
        : /layer[- ]?1/.test(lower)
          ? "layer-1"
          : /layer[- ]?2/.test(lower)
            ? "layer-2"
            : /defi/.test(lower)
              ? "decentralized-finance-defi"
              : null;
    if (cat) return { kind: "sector", category: cat };
  }
  if (coins[0]) return { kind: "coin", coin: coins[0] };
  if (isFeed && /market|today|overall/.test(lower)) return { kind: "market" };
  if (isFeed) return { kind: "feed" };
  return { kind: "market" };
}

export function intentToCalls(
  i: Intent,
): { name: string; input: Record<string, unknown> }[] {
  switch (i.kind) {
    case "token":
      return [
        {
          name: "get_token_report",
          input: { network: i.network, address: i.address },
        },
      ];
    case "derivatives_asset":
      return [{ name: "get_derivatives_asset", input: { coin: i.coin } }];
    case "derivatives_overview":
      return [{ name: "get_derivatives_overview", input: { limit: 20 } }];
    case "liquidity":
      return [{ name: "get_exchange_liquidity", input: { coin: i.coin } }];
    case "pool_stress":
      return [{ name: "get_pool_stress", input: {} }];
    case "compare":
      return [{ name: "compare_assets", input: { coins: i.coins, days: 90 } }];
    case "sector":
      return [{ name: "get_sector", input: { category: i.category } }];
    case "coin":
      return [{ name: "get_coin_research", input: { coin: i.coin } }];
    case "feed":
      return [{ name: "get_intelligence_feed", input: { category: "all" } }];
    case "market":
      return [
        { name: "get_market_overview", input: {} },
        { name: "get_intelligence_feed", input: { category: "all" } },
      ];
  }
}

const fm = (x: Metric) =>
  `${x.label}: ${x.value === null ? "unavailable" : formatMetric(x.value, x.unit)}`;

/** Build a templated answer strictly from tool outputs. */
export function templateAnswer(i: Intent, results: ToolResult[]): AskAnswer {
  const metrics = results.flatMap((r) => r.metrics);
  const obs = results.flatMap((r) => r.observations);
  const pick = (keys: string[]) =>
    keys
      .map((k) => metrics.find((x) => x.key === k))
      .filter((x): x is Metric => Boolean(x));
  const points = (ms: Metric[]) =>
    ms.map((x) => ({ text: fm(x), metricKeys: [x.key] }));
  const obsLines = obs
    .slice(0, 5)
    .map((x) => ({
      text: `${x.severity.toUpperCase()}: ${x.title}`,
      metricKeys: x.metrics.map((mm) => mm.key),
    }));
  const base: AskAnswer = {
    headline: "",
    body: "",
    keyPoints: [],
    caveats: [
      "Generated by TIDAL's deterministic engine from CoinGecko data. No AI narrative was used for this answer.",
    ],
    followUps: [],
  };

  switch (i.kind) {
    case "token": {
      const data = results[0]?.data as
        | {
            token?: { symbol?: string };
            risk?: { summary?: string };
            unavailableSections?: string[];
          }
        | undefined;
      return {
        ...base,
        headline: `Token investigation for ${data?.token?.symbol ?? "this address"}.`,
        body: data?.risk?.summary ?? "",
        keyPoints: [...points(metrics.slice(0, 8)), ...obsLines],
        caveats: [
          ...base.caveats,
          ...(data?.unavailableSections?.length
            ? [`Unavailable sections: ${data.unavailableSections.join(", ")}.`]
            : []),
          "Passing checks does not mean a token is safe.",
        ],
        followUps: [
          "Open the full Token Investigation Report for holders and pools.",
        ],
      };
    }
    case "derivatives_asset":
    case "derivatives_overview":
      return {
        ...base,
        headline: (() => {
          const oi = metrics.find((x) => x.key === "oi_change_24h");
          const f = metrics.find((x) => x.key === "funding_oi_weighted");
          const parts = [
            oi && oi.value !== null
              ? `Open interest ${oi.value >= 0 ? "rose" : "fell"} ${formatMetric(Math.abs(oi.value), "pct", "level")} over 24h`
              : null,
            f && f.value !== null
              ? `OI-weighted funding is ${formatMetric(f.value, "rate_pct")} per interval (${f.value > 0 ? "longs pay shorts" : f.value < 0 ? "shorts pay longs" : "neutral"})`
              : null,
          ].filter(Boolean);
          const lead = parts.length ? parts.join("; ") + "." : "";
          return `${lead} ${obs.length ? `${obs.length} derivatives observation(s) detected.` : "No derivatives detection rules are triggered."}`.trim();
        })(),
        body: "Open interest shows how much exposure is open — it cannot tell you whether that exposure is mostly long or short.",
        keyPoints: [
          ...points(
            pick([
              "open_interest",
              "oi_change_24h",
              "funding_oi_weighted",
              "funding_annualised",
              "basis_oi_weighted",
              "turnover",
              "deriv_to_spot",
            ]),
          ),
          ...obsLines,
        ],
        followUps: ["Open Perp Intelligence for the venue-by-venue breakdown."],
      };
    case "liquidity":
      return {
        ...base,
        headline: "Exchange liquidity snapshot (±2% order-book depth).",
        body: "Depth is the USD needed to move each venue's price by 2%. It changes constantly.",
        keyPoints: [...points(metrics.slice(0, 8)), ...obsLines],
      };
    case "pool_stress":
      return {
        ...base,
        headline: obs.length
          ? `${obs.length} pool stress observation(s).`
          : "No pool stress rules triggered.",
        body: "Pool reserves are the value held in a pool, not executable depth.",
        keyPoints: obsLines,
      };
    case "compare": {
      const d = results[0]?.data as
        | {
            series?: {
              id: string;
              periodReturnPct: number | null;
              volatilityAnnualisedPct: number | null;
              maxDrawdownPct: number | null;
            }[];
            days?: number;
          }
        | undefined;
      return {
        ...base,
        headline: `Comparison over ${d?.days ?? 90} days.`,
        body: "Returns are from indexed CoinGecko price series; volatility is annualised from the series' native granularity.",
        keyPoints: (d?.series ?? []).map((s) => ({
          text: `${s.id}: return ${formatMetric(s.periodReturnPct, "pct")}, volatility ${formatMetric(s.volatilityAnnualisedPct, "pct", "level")} (annualised), max drawdown ${formatMetric(s.maxDrawdownPct, "pct", "level")}`,
          metricKeys: [],
        })),
      };
    }
    case "sector":
      return {
        ...base,
        headline: "Sector snapshot.",
        body: "Breadth shows how many of the sector's coins rose; concentration shows how dominated it is by its largest members.",
        keyPoints: points(metrics),
      };
    case "coin":
      return {
        ...base,
        headline: "Coin research snapshot.",
        body: "Performance, volatility and relative metrics are calculated deterministically from CoinGecko price history.",
        keyPoints: points(
          pick([
            "price",
            "market_cap",
            "volume_24h",
            "change_24h",
            "perf_7d",
            "perf_30d",
            "perf_1y",
            "vol_90d",
            "max_dd_1y",
            "rel_btc_30d",
            "rel_cat_30d",
          ]).length
            ? pick([
                "price",
                "market_cap",
                "volume_24h",
                "change_24h",
                "perf_7d",
                "perf_30d",
                "perf_1y",
                "vol_90d",
                "max_dd_1y",
                "rel_btc_30d",
                "rel_cat_30d",
              ])
            : metrics.slice(0, 10),
        ),
        followUps: [
          "Open Market Research for charts, competitors and methodology.",
        ],
      };
    case "feed":
    case "market":
      return {
        ...base,
        headline: "Market overview and current TIDAL observations.",
        body: obs.length
          ? "These observations come from TIDAL's detection rules. Expand them in the Intelligence Feed for supporting metrics."
          : "No detection rules are currently triggered.",
        keyPoints: [...points(metrics.slice(0, 4)), ...obsLines],
      };
  }
}
