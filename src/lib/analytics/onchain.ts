import type { Pool } from "../coingecko/schemas";
import {
  derivedMetric,
  rawMetric,
  type Metric,
  type Observation,
  type Source,
} from "../provenance";
import { scoreConfidence } from "./confidence";
import { isNum, ratio } from "./math";
import { RULE_DESCRIPTIONS, type RuleThresholds } from "./rules";

/**
 * Onchain pool & liquidity analytics.
 *
 * IMPORTANT DISTINCTION
 *  - `reserve_in_usd` is the total value of tokens held in an AMM pool.
 *    It is NOT executable order-book depth. The price impact of a trade
 *    depends on the AMM curve (and for concentrated-liquidity pools, on
 *    how much liquidity sits near the current price), so a pool with $1M
 *    in reserves does not let you trade $1M without large slippage.
 */

const n = (v: unknown) =>
  v === null || v === undefined || v === ""
    ? null
    : Number.isFinite(Number(v))
      ? Number(v)
      : null;

export interface PoolRow {
  id: string;
  network: string;
  address: string;
  name: string;
  dex: string | null;
  baseTokenId: string | null;
  baseTokenAddress: string | null;
  baseSymbol: string | null;
  baseName: string | null;
  quoteSymbol: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  reserveUsd: number | null;
  lockedLiquidityPct: number | null;
  createdAt: string | null;
  ageHours: number | null;
  priceChange: {
    m5: number | null;
    h1: number | null;
    h6: number | null;
    h24: number | null;
  };
  volume: {
    m5: number | null;
    h1: number | null;
    h6: number | null;
    h24: number | null;
  };
  tx24h: {
    buys: number | null;
    sells: number | null;
    buyers: number | null;
    sellers: number | null;
  };
  tx1h: { buys: number | null; sells: number | null };
  volumeToReserve: number | null;
  buySellRatio24h: number | null;
  avgTradeUsd24h: number | null;
}

export interface IncludedToken {
  id: string;
  type: string;
  attributes: {
    name?: string | null;
    symbol?: string | null;
    address?: string | null;
    image_url?: string | null;
  };
}

export function normalisePool(
  p: Pool,
  included: IncludedToken[] = [],
  now = Date.now(),
): PoolRow {
  const a = p.attributes;
  const rel = p.relationships;
  const baseId = rel?.base_token?.data?.id ?? null;
  const quoteId = rel?.quote_token?.data?.id ?? null;
  const base = included.find((i) => i.id === baseId);
  const quote = included.find((i) => i.id === quoteId);
  const network = rel?.network?.data?.id ?? p.id.split("_")[0];
  const created = a.pool_created_at ?? null;
  const ageHours = created ? (now - Date.parse(created)) / 3_600_000 : null;
  const reserve = n(a.reserve_in_usd);
  const vol24 = n(a.volume_usd?.h24);
  const buys = n(a.transactions?.h24?.buys);
  const sells = n(a.transactions?.h24?.sells);
  const [nameBase, nameQuote] = a.name.split(" / ");
  return {
    id: p.id,
    network,
    address: a.address,
    name: a.name,
    dex: rel?.dex?.data?.id ?? null,
    baseTokenId: baseId,
    baseTokenAddress:
      base?.attributes.address ??
      (baseId ? baseId.split("_").slice(1).join("_") : null),
    baseSymbol: base?.attributes.symbol ?? nameBase ?? null,
    baseName: base?.attributes.name ?? null,
    quoteSymbol: quote?.attributes.symbol ?? nameQuote?.split(" ")[0] ?? null,
    priceUsd: n(a.base_token_price_usd),
    fdvUsd: n(a.fdv_usd),
    marketCapUsd: n(a.market_cap_usd),
    reserveUsd: reserve,
    lockedLiquidityPct: n(a.locked_liquidity_percentage),
    createdAt: created,
    ageHours: ageHours !== null && Number.isFinite(ageHours) ? ageHours : null,
    priceChange: {
      m5: n(a.price_change_percentage?.m5),
      h1: n(a.price_change_percentage?.h1),
      h6: n(a.price_change_percentage?.h6),
      h24: n(a.price_change_percentage?.h24),
    },
    volume: {
      m5: n(a.volume_usd?.m5),
      h1: n(a.volume_usd?.h1),
      h6: n(a.volume_usd?.h6),
      h24: vol24,
    },
    tx24h: {
      buys,
      sells,
      buyers: n(a.transactions?.h24?.buyers),
      sellers: n(a.transactions?.h24?.sellers),
    },
    tx1h: {
      buys: n(a.transactions?.h1?.buys),
      sells: n(a.transactions?.h1?.sells),
    },
    volumeToReserve: ratio(vol24, reserve),
    buySellRatio24h: ratio(buys, sells),
    avgTradeUsd24h:
      buys !== null && sells !== null && buys + sells > 0 && vol24 !== null
        ? vol24 / (buys + sells)
        : null,
  };
}

export function poolSource(base: Source, row: PoolRow): Source {
  return { ...base, network: row.network, address: row.address };
}

export function poolMetrics(row: PoolRow, src: Source): Metric[] {
  const s = poolSource(src, row);
  return [
    rawMetric("reserve", "Pool reserves (USD)", row.reserveUsd, "usd", {
      ...s,
      period: "snapshot",
    }),
    rawMetric("volume_24h", "Pool volume 24h", row.volume.h24, "usd", {
      ...s,
      period: "24h",
    }),
    rawMetric(
      "price_change_24h",
      "Price change 24h",
      row.priceChange.h24,
      "pct",
      { ...s, period: "24h" },
    ),
    rawMetric("fdv", "FDV", row.fdvUsd, "usd", { ...s, period: "snapshot" }),
    derivedMetric(
      "volume_to_reserve",
      "Volume / reserves (24h)",
      row.volumeToReserve,
      "ratio",
      [s],
      "Pool 24h volume_usd ÷ reserve_in_usd. High values mean the pool's reserves turn over many times per day relative to trading activity.",
    ),
    derivedMetric(
      "buy_sell_ratio",
      "Buys / sells (24h)",
      row.buySellRatio24h,
      "ratio",
      [s],
      "Count of buy transactions ÷ count of sell transactions over 24h (transaction counts, not volume).",
    ),
    derivedMetric(
      "avg_trade",
      "Average trade size (24h)",
      row.avgTradeUsd24h,
      "usd",
      [s],
      "24h volume ÷ (buys + sells).",
    ),
  ];
}

/**
 * Pool health classification for execution context. Deterministic and
 * explicitly framed around reserves, not order-book depth.
 */
export function poolHealth(row: PoolRow): {
  label: "deep" | "moderate" | "thin" | "very_thin" | "unknown";
  notes: string[];
} {
  const notes: string[] = [];
  const r = row.reserveUsd;
  if (!isNum(r))
    return { label: "unknown", notes: ["Pool reserves were not reported"] };
  let label: "deep" | "moderate" | "thin" | "very_thin" =
    r >= 5_000_000
      ? "deep"
      : r >= 500_000
        ? "moderate"
        : r >= 50_000
          ? "thin"
          : "very_thin";
  if (isNum(row.volumeToReserve) && row.volumeToReserve > 20) {
    notes.push(
      `24h volume is ${row.volumeToReserve.toFixed(1)}× reserves — activity is large relative to the liquidity available.`,
    );
    if (label === "deep") label = "moderate";
  }
  if (isNum(row.fdvUsd) && r > 0 && row.fdvUsd / r > 200) {
    notes.push(
      `FDV is ${(row.fdvUsd / r).toFixed(0)}× pool reserves — a large valuation is supported by comparatively little pooled liquidity.`,
    );
  }
  if (isNum(row.ageHours) && row.ageHours < 24)
    notes.push(
      "Pool is less than 24 hours old; liquidity may be added or removed quickly.",
    );
  notes.push(
    "Reserves are the value held in the pool, not executable depth: realised slippage depends on the AMM curve and trade size.",
  );
  return { label, notes };
}

/** Rough constant-product price impact estimate for a trade size, %. Only valid for x·y=k pools; labelled as an estimate. */
export function cpmmPriceImpactPct(
  tradeUsd: number,
  reserveUsd: number | null,
): number | null {
  if (!isNum(reserveUsd) || reserveUsd <= 0) return null;
  const sideReserve = reserveUsd / 2; // assumes ~50/50 value split
  return (tradeUsd / (sideReserve + tradeUsd)) * 100;
}

// ------------------------------------------------------------------ detection
/** Major assets: pools of these against each other are deep concentrated-liquidity venues where high turnover is normal. */
export const MAJOR_SYMBOLS = new Set([
  "SOL",
  "WSOL",
  "USDC",
  "USDT",
  "ETH",
  "WETH",
  "BTC",
  "WBTC",
  "CBBTC",
  "JITOSOL",
  "MSOL",
  "BSOL",
  "JUPSOL",
  "USD1",
  "PYUSD",
  "USDS",
  "DAI",
]);
export function isMajorPair(row: PoolRow) {
  return (
    MAJOR_SYMBOLS.has((row.baseSymbol ?? "").toUpperCase()) &&
    MAJOR_SYMBOLS.has((row.quoteSymbol ?? "").toUpperCase())
  );
}

export function detectPoolStress(
  rows: PoolRow[],
  src: Source,
  rules: RuleThresholds,
  now = new Date(),
): Observation[] {
  const out: Observation[] = [];
  for (const row of rows) {
    if (!isNum(row.reserveUsd) || row.reserveUsd < rules.poolMinReserveUsd)
      continue;
    if (isMajorPair(row)) continue; // concentrated-liquidity major pairs routinely turn over many times their reserves
    const s = poolSource(src, row);
    const metrics = poolMetrics(row, src);
    const completeness =
      [
        row.reserveUsd,
        row.volume.h24,
        row.priceChange.h24,
        row.tx24h.buys,
      ].filter(isNum).length / 4;
    const label = `${row.name}${row.dex ? ` · ${row.dex}` : ""}`;
    const vr = row.volumeToReserve;
    if (isNum(vr) && vr >= rules.poolVolumeToReserveStress) {
      const largeMove =
        isNum(row.priceChange.h24) &&
        Math.abs(row.priceChange.h24) >= rules.poolLargeMovePct;
      const ruleId = largeMove
        ? "liquidity.large_move_thin_pool"
        : "liquidity.volume_vs_reserve";
      out.push({
        id: `${ruleId}:${row.id}`,
        ruleId,
        title: largeMove
          ? `${row.baseSymbol ?? row.name}: ${row.priceChange.h24! >= 0 ? "+" : ""}${row.priceChange.h24!.toFixed(1)}% move on heavily-traded pool`
          : `${row.baseSymbol ?? row.name}: trading activity far exceeds pool liquidity`,
        asset: label,
        assetRef: { kind: "pool", id: row.address, network: row.network },
        category: "liquidity",
        severity:
          vr >= rules.poolVolumeToReserveStress * 3 || largeMove
            ? "high"
            : "medium",
        detectedAt: now.toISOString(),
        confidence: scoreConfidence({
          completeness,
          sources: 1,
          margin: vr / rules.poolVolumeToReserveStress,
          notes: [
            "Single-pool observation; other pools for this token may hold more liquidity",
          ],
        }),
        detectionLogic: RULE_DESCRIPTIONS[ruleId](rules),
        metrics,
        explanation: `This pool traded $${fmt(row.volume.h24)} in 24h against $${fmt(row.reserveUsd)} of reserves (${vr.toFixed(1)}×). When volume is large relative to reserves, each trade moves price more, so execution for larger orders can be expensive. ${
          largeMove
            ? `Price moved ${row.priceChange.h24!.toFixed(1)}% over the same period. `
            : ""
        }Reserves are not the same as executable depth.`,
        monitorNext: [
          "Whether reserves change (liquidity added or removed)",
          "Buy/sell transaction balance over 1h vs 24h",
          "Whether other pools for the token have deeper liquidity",
        ],
        dataSources: [`CoinGecko ${s.endpoint}`],
      });
    }
  }
  return out;
}

export function detectNewPools(
  rows: PoolRow[],
  src: Source,
  rules: RuleThresholds,
  now = new Date(),
): Observation[] {
  return rows
    .filter(
      (r) =>
        isNum(r.ageHours) &&
        r.ageHours <= rules.newPoolMaxAgeHours &&
        isNum(r.reserveUsd) &&
        r.reserveUsd >= rules.newPoolMinReserveUsd,
    )
    .slice(0, 6)
    .map((row) => {
      const health = poolHealth(row);
      return {
        id: `onchain.new_pool:${row.id}`,
        ruleId: "onchain.new_pool",
        title: `New Solana pool: ${row.name}`,
        asset: `${row.baseName ?? row.baseSymbol ?? row.name}`,
        assetRef: {
          kind: "token" as const,
          id: row.baseTokenAddress ?? row.address,
          network: row.network,
        },
        category: "onchain" as const,
        severity: (row.reserveUsd! >= 1_000_000
          ? "medium"
          : "low") as Observation["severity"],
        detectedAt: now.toISOString(),
        confidence: scoreConfidence({
          completeness:
            [row.reserveUsd, row.volume.h24, row.createdAt].filter(
              (x) => x !== null,
            ).length / 3,
          sources: 1,
          notes: [
            "New pools have little history; security and holder data should be checked before drawing conclusions",
          ],
        }),
        detectionLogic: RULE_DESCRIPTIONS["onchain.new_pool"](rules),
        metrics: poolMetrics(row, src),
        explanation: `A ${row.dex ?? "DEX"} pool for ${row.baseSymbol ?? "this token"} was created ${row.ageHours!.toFixed(1)}h ago and holds $${fmt(row.reserveUsd)} in reserves, with $${fmt(row.volume.h24)} traded so far. ${health.notes[0] ?? ""}`,
        monitorNext: [
          "Token security checks (mint/freeze authority, honeypot status)",
          "Top-holder concentration",
          "Whether reserves are maintained over the next 24h",
        ],
        dataSources: [`CoinGecko ${src.endpoint}`],
      };
    });
}

export function fmt(v: number | null | undefined): string {
  if (!isNum(v)) return "n/a";
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(2) + "T";
  if (a >= 1e9) return (v / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return (v / 1e3).toFixed(1) + "K";
  return v.toFixed(2);
}
