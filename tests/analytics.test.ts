import { describe, expect, it } from "vitest";
import {
  annualiseFunding,
  crossMarketSpread,
  hhi,
  maxDrawdown,
  median,
  pctChange,
  percentileRank,
  ratio,
  realisedVolatility,
  topNShare,
  valueAgo,
  weightedMean,
} from "@/lib/analytics/math";
import {
  classifyRegime,
  detectDerivatives,
  summariseUnderlying,
} from "@/lib/analytics/derivatives";
import { DEFAULT_RULES } from "@/lib/analytics/rules";
import { assessTokenRisk } from "@/lib/analytics/token-risk";
import { scoreConfidence } from "@/lib/analytics/confidence";
import {
  cpmmPriceImpactPct,
  detectPoolStress,
  normalisePool,
  poolHealth,
} from "@/lib/analytics/onchain";
import type {
  DerivativeTicker,
  Pool,
  Underlying,
} from "@/lib/coingecko/schemas";

const src = { endpoint: "/test", retrievedAt: "2026-01-01T00:00:00Z" };

describe("math primitives", () => {
  it("pctChange handles normal, zero and missing inputs", () => {
    expect(pctChange(100, 110)).toBeCloseTo(10);
    expect(pctChange(100, 90)).toBeCloseTo(-10);
    expect(pctChange(0, 10)).toBeNull();
    expect(pctChange(null, 10)).toBeNull();
  });
  it("ratio returns null on zero denominator", () => {
    expect(ratio(10, 4)).toBe(2.5);
    expect(ratio(10, 0)).toBeNull();
  });
  it("median, weightedMean", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(weightedMean([1, 3], [1, 3])).toBeCloseTo(2.5);
    expect(weightedMean([1, NaN], [1, 1])).toBe(1);
  });
  it("concentration metrics", () => {
    expect(topNShare([50, 30, 20], 1)).toBeCloseTo(50);
    expect(topNShare([50, 30, 20], 2)).toBeCloseTo(80);
    expect(hhi([0.5, 0.5])).toBeCloseTo(5000);
    expect(hhi([1])).toBeCloseTo(10000);
  });
  it("volatility and drawdown", () => {
    expect(realisedVolatility([100, 100, 100], 365)).toBe(0);
    expect(realisedVolatility([100], 365)).toBeNull();
    expect(maxDrawdown([100, 120, 60, 90])).toBeCloseTo(-50);
  });
  it("cross market spread, percentile, valueAgo, funding", () => {
    expect(crossMarketSpread([100, 101])!.spreadPct).toBeCloseTo(1);
    expect(crossMarketSpread([100])).toBeNull();
    expect(percentileRank(5, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBeCloseTo(45);
    expect(
      valueAgo(
        [
          [0, 1],
          [1000, 2],
          [2000, 3],
        ],
        1000,
      ),
    ).toBe(2);
    expect(annualiseFunding(0.01, 8)).toBeCloseTo(10.95);
  });
});

describe("positioning regimes", () => {
  const r = DEFAULT_RULES;
  it("classifies all four quadrants and neutral", () => {
    expect(classifyRegime(5, 6, r)).toBe("price_up_oi_up");
    expect(classifyRegime(5, -6, r)).toBe("price_up_oi_down");
    expect(classifyRegime(-5, 6, r)).toBe("price_down_oi_up");
    expect(classifyRegime(-5, -6, r)).toBe("price_down_oi_down");
    expect(classifyRegime(1, 1, r)).toBe("neutral");
    expect(classifyRegime(null, 5, r)).toBe("insufficient_data");
  });

  const u: Underlying = {
    id: "bitcoin",
    symbol: "btc",
    name: "Bitcoin",
    underlying_type: "coin",
    current_price: 50000,
    price_change_percentage_24h: -6,
    open_interest: 40e9,
    open_interest_change_percentage_1h: 0.5,
    open_interest_change_percentage_24h: 12,
    funding_rate: 0.05,
    total_volume: 80e9,
  };
  const t = (
    market: string,
    funding: number,
    oi: number,
  ): DerivativeTicker => ({
    market,
    symbol: "BTCUSDT",
    index_id: "BTC",
    coin_id: "bitcoin",
    exchange_id: market.toLowerCase(),
    price: "50000",
    price_percentage_change_24h: -5,
    contract_type: "perpetual",
    index: 50010,
    basis: -0.02,
    spread: 0.01,
    funding_rate: funding,
    open_interest: oi,
    volume_24h: 1e9,
    last_traded_at: Math.floor(Date.now() / 1000),
    expired_at: null,
  });
  const tickers = [t("A", 0.04, 10e9), t("B", 0.06, 10e9), t("C", -0.01, 1e9)];

  it("summarises venues with OI-weighted funding", () => {
    const s = summariseUnderlying(u, tickers, src, src, r);
    expect(s.venueCount).toBe(3);
    expect(s.oiWeightedFundingPct).toBeCloseTo(
      (0.04 * 10 + 0.06 * 10 - 0.01 * 1) / 21,
    );
    expect(s.regime).toBe("price_down_oi_up");
    expect(s.turnover).toBeCloseTo(3e9 / 21e9); // Σ ticker volume ÷ Σ ticker OI
  });

  it("emits a divergence observation that never claims long/short direction", () => {
    const s = summariseUnderlying(u, tickers, src, src, r);
    const obs = detectDerivatives(s, r);
    const div = obs.find(
      (o) => o.ruleId === "deriv.divergence.price_down_oi_up",
    );
    expect(div).toBeDefined();
    expect(div!.explanation).toMatch(
      /cannot establish whether that exposure is predominantly long or short/,
    );
    expect(obs.find((o) => o.ruleId === "deriv.oi_expansion")).toBeDefined();
    expect(obs.find((o) => o.ruleId === "deriv.funding_extreme")).toBeDefined();
    for (const o of obs) {
      expect(o.explanation).not.toMatch(/liquidat/i);
      expect(o.metrics.length).toBeGreaterThan(0);
      for (const m of o.metrics) expect(m.sources.length).toBeGreaterThan(0);
      expect(o.confidence.score).toBeGreaterThan(0);
    }
  });

  it("ignores underlyings below the OI floor", () => {
    const small = summariseUnderlying(
      { ...u, open_interest: 1e6 },
      tickers,
      src,
      src,
      r,
    );
    expect(detectDerivatives(small, r)).toHaveLength(0);
  });
});

describe("token risk assessment", () => {
  it("never declares a token safe and reports unavailable data", () => {
    const res = assessTokenRisk({
      mintAuthority: "no",
      freezeAuthority: "no",
      isHoneypot: "no",
      gtScore: 80,
      gtVerified: true,
      top10Pct: 10,
      holderCount: 50000,
      totalReserveUsd: 5e6,
      fdvUsd: 50e6,
      volume24hUsd: 1e6,
      oldestPoolAgeHours: 24 * 100,
      hasSocials: true,
    });
    expect(res.flags).toBe(0);
    expect(res.summary).toMatch(/does not mean the token is safe/);
  });
  it("flags active authorities and marks missing fields unavailable", () => {
    const res = assessTokenRisk({
      mintAuthority: "yes",
      freezeAuthority: "unknown",
      isHoneypot: null,
      gtScore: null,
      gtVerified: null,
      top10Pct: 72,
      holderCount: null,
      totalReserveUsd: 20000,
      fdvUsd: 10e6,
      volume24hUsd: null,
      oldestPoolAgeHours: 3,
      hasSocials: null,
    });
    expect(res.factors.find((f) => f.id === "mint_authority")!.status).toBe(
      "flag",
    );
    expect(res.factors.find((f) => f.id === "freeze_authority")!.status).toBe(
      "unavailable",
    );
    expect(res.factors.find((f) => f.id === "top10")!.status).toBe("flag");
    expect(res.unavailable).toBeGreaterThanOrEqual(4);
  });
});

describe("confidence", () => {
  it("rewards completeness and agreement", () => {
    const hi = scoreConfidence({
      completeness: 1,
      sources: 8,
      agreement: 1,
      freshnessMinutes: 2,
      margin: 3,
    });
    const lo = scoreConfidence({
      completeness: 0.25,
      sources: 1,
      agreement: 0.2,
      freshnessMinutes: 600,
      margin: 1,
    });
    expect(hi.level).toBe("high");
    expect(lo.level).toBe("low");
    expect(hi.score).toBeGreaterThan(lo.score);
  });
});

describe("onchain pools", () => {
  const pool: Pool = {
    id: "solana_POOL1",
    type: "pool",
    attributes: {
      address: "POOL1",
      name: "TEST / SOL",
      pool_created_at: new Date(Date.now() - 5 * 3600_000).toISOString(),
      base_token_price_usd: "0.01",
      fdv_usd: "100000000",
      market_cap_usd: null,
      reserve_in_usd: "200000",
      price_change_percentage: { h24: "40" },
      transactions: {
        h24: { buys: 900, sells: 300, buyers: 400, sellers: 200 },
      },
      volume_usd: { h24: "5000000" },
    },
    relationships: {
      base_token: { data: { id: "solana_TOKEN1" } },
      network: { data: { id: "solana" } },
      dex: { data: { id: "raydium" } },
    },
  };
  it("normalises and computes ratios", () => {
    const row = normalisePool(pool);
    expect(row.volumeToReserve).toBeCloseTo(25);
    expect(row.buySellRatio24h).toBeCloseTo(3);
    expect(row.baseTokenAddress).toBe("TOKEN1");
    expect(row.ageHours).toBeGreaterThan(4.9);
  });
  it("detects liquidity stress and labels reserves as not depth", () => {
    const row = normalisePool(pool);
    const obs = detectPoolStress([row], src, DEFAULT_RULES);
    expect(obs).toHaveLength(1);
    expect(obs[0].ruleId).toBe("liquidity.large_move_thin_pool");
    expect(obs[0].explanation).toMatch(/not the same as executable depth/);
    const h = poolHealth(row);
    expect(h.notes.join(" ")).toMatch(/not executable depth/);
  });
  it("estimates CPMM price impact", () => {
    expect(cpmmPriceImpactPct(10000, 200000)).toBeCloseTo(
      (10000 / 110000) * 100,
    );
    expect(cpmmPriceImpactPct(10000, null)).toBeNull();
  });
});
