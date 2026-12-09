import "server-only";
import { CoinGeckoError } from "../coingecko/client";
import { walletBalances, walletPnl } from "../coingecko/endpoints";
import { hhi, topNShare } from "../analytics/math";
import { getRules } from "../analytics/rules";
import {
  derivedMetric,
  rawMetric,
  toNum,
  type Metric,
  type Source,
} from "../provenance";

export interface WalletHolding {
  address: string;
  name: string | null;
  symbol: string | null;
  coingeckoId: string | null;
  balance: number | null;
  priceUsd: number | null;
  valueUsd: number | null;
  change24h: number | null;
  liquidityUsd: number | null;
  sharePct: number | null;
  flags: string[];
}

/**
 * Read-only wallet intelligence for a PUBLIC Solana address, using
 * CoinGecko's onchain wallet endpoints. Nothing here signs, sends or
 * requests transactions.
 */
export async function getWalletIntel(address: string) {
  const rules = getRules();
  const [bal, pnl] = await Promise.allSettled([
    walletBalances(address),
    walletPnl(address),
  ]);
  if (bal.status === "rejected") throw bal.reason;

  const b = bal.value;
  const src: Source = {
    endpoint: b.meta.endpoint,
    params: b.meta.params,
    network: "solana",
    address,
    retrievedAt: b.meta.retrievedAt,
  };
  const a = b.data.data.attributes;
  const total = toNum(a.total_value_usd);

  const holdings: WalletHolding[] = a.balances.map((h) => {
    const value = toNum(h.value_usd);
    const liq = toNum(h.total_reserve_in_usd);
    const flags: string[] = [];
    if (!h.coingecko_coin_id) flags.push("Not listed on CoinGecko coin pages");
    if (liq !== null && liq < rules.poolMinReserveUsd)
      flags.push("Thin onchain liquidity");
    if (liq !== null && value !== null && liq > 0 && value / liq > 0.05)
      flags.push("Position is >5% of the token's pool reserves");
    return {
      address: h.address,
      name: h.name ?? null,
      symbol: h.symbol ?? null,
      coingeckoId: h.coingecko_coin_id ?? null,
      balance: toNum(h.balance),
      priceUsd: toNum(h.price_usd),
      valueUsd: value,
      change24h: toNum(h.h24_price_change_percentage),
      liquidityUsd: liq,
      sharePct: total && value !== null ? (value / total) * 100 : null,
      flags,
    };
  });

  const values = holdings.map((h) => h.valueUsd ?? 0).filter((v) => v > 0);
  const valueSum = values.reduce((x, y) => x + y, 0);
  const weighted24h = total
    ? holdings.reduce((s, h) => s + (h.valueUsd ?? 0) * (h.change24h ?? 0), 0) /
      total
    : null;

  const metrics: Metric[] = [
    rawMetric(
      "total_value",
      "Total value (tracked tokens)",
      a.total_value_usd,
      "usd",
      src,
      "Sum of token balances × CoinGecko onchain USD prices, as reported by CoinGecko.",
    ),
    rawMetric(
      "holdings",
      "Tokens held",
      a.total_holdings ?? a.balances.length,
      "count",
      src,
    ),
    derivedMetric(
      "top1",
      "Largest holding share",
      topNShare(values, 1),
      "pct",
      [src],
      "Value of the largest holding ÷ total wallet value.",
    ),
    derivedMetric(
      "top3",
      "Top-3 holdings share",
      topNShare(values, 3),
      "pct",
      [src],
      "Combined value of the three largest holdings ÷ total wallet value.",
    ),
    derivedMetric(
      "hhi",
      "Concentration (HHI)",
      hhi(values.map((v) => v / valueSum)),
      "count",
      [src],
      "Herfindahl–Hirschman Index of holding values (0–10,000).",
    ),
    derivedMetric(
      "weighted_24h",
      "Value-weighted 24h change",
      weighted24h,
      "pct",
      [src],
      "Σ(holding value × 24h price change) ÷ total value. Approximates portfolio 24h move at current balances.",
    ),
    derivedMetric(
      "flagged_value",
      "Value in thinly traded tokens",
      total
        ? (holdings
            .filter((h) => h.flags.includes("Thin onchain liquidity"))
            .reduce((s, h) => s + (h.valueUsd ?? 0), 0) /
            total) *
            100
        : null,
      "pct",
      [src],
      `Share of wallet value in tokens whose pools hold less than $${rules.poolMinReserveUsd.toLocaleString()} in reserves.`,
    ),
  ];

  let pnlResult: { metrics: Metric[]; unavailable: string | null } = {
    metrics: [],
    unavailable: null,
  };
  if (pnl.status === "fulfilled") {
    const p = pnl.value;
    const psrc: Source = {
      endpoint: p.meta.endpoint,
      params: p.meta.params,
      network: "solana",
      address,
      retrievedAt: p.meta.retrievedAt,
    };
    const pa = p.data.data.attributes;
    pnlResult.metrics = [
      rawMetric(
        "realized_pnl",
        "Realised PnL",
        pa.total_realized_pnl_usd,
        "usd",
        psrc,
        "Reported by CoinGecko from the wallet's onchain trade history.",
      ),
      rawMetric(
        "unrealized_pnl",
        "Unrealised PnL",
        pa.total_unrealized_pnl_usd,
        "usd",
        psrc,
        "Reported by CoinGecko: current value vs. cost basis of open holdings.",
      ),
    ];
    if (pnlResult.metrics.every((m) => m.value === null))
      pnlResult.unavailable =
        "CoinGecko returned no PnL history for this wallet.";
  } else {
    const e = pnl.reason;
    pnlResult = {
      metrics: [],
      unavailable:
        e instanceof CoinGeckoError ? e.publicMessage : "PnL data unavailable.",
    };
  }

  return {
    address,
    network: "solana",
    retrievedAt: b.meta.retrievedAt,
    metrics,
    holdings,
    pnl: pnlResult,
    sources: [src],
    notes: [
      "Read-only: TIDAL only reads public onchain data for this address. It never requests signatures for transactions, seed phrases or private keys.",
      "Balances cover tokens CoinGecko can price; unpriced or very small tokens may be omitted.",
    ],
  };
}
