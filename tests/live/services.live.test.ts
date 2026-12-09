import { describe, expect, it } from "vitest";
import {
  getMarketOverview,
  detectSectorMoves,
  detectUnusualActivity,
} from "@/lib/services/market";
import {
  getDerivativesOverview,
  getUnderlyingDetail,
} from "@/lib/services/derivatives";
import {
  buildTokenReport,
  discoverPools,
  getSolanaPoolSignals,
} from "@/lib/services/onchain";
import {
  getCexLiquidity,
  getLiquidityStressMonitor,
} from "@/lib/services/liquidity";
import {
  compareAssets,
  researchCategory,
  researchCoin,
} from "@/lib/services/research";
import { getKeyUsage } from "@/lib/coingecko/endpoints";

const KEY = process.env.COINGECKO_API_KEY!;
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const noKey = (x: unknown) => expect(JSON.stringify(x)).not.toContain(KEY);
const log = (label: string, v: unknown) =>
  console.log(
    `\n[${label}]`,
    typeof v === "string" ? v : JSON.stringify(v).slice(0, 600),
  );

describe.skipIf(!KEY)("live CoinGecko services", () => {
  it("key usage", async () => {
    const u = await getKeyUsage();
    log("plan", {
      plan: u.data.plan,
      rpm: u.data.rate_limit_request_per_minute,
      remaining: u.data.current_remaining_monthly_calls,
    });
    noKey(u);
  });
  it("market overview", async () => {
    const o = await getMarketOverview();
    expect(o.majors.map((m) => m.id)).toEqual([
      "bitcoin",
      "ethereum",
      "solana",
    ]);
    expect(
      o.metrics.find((m) => m.key === "total_mcap")!.value,
    ).toBeGreaterThan(1e11);
    expect(o.trending.length).toBeGreaterThan(0);
    log("overview", {
      mcap: o.metrics[0].value,
      btc: o.majors[0].price,
      leading: o.leadingCategories
        .slice(0, 3)
        .map((c) => `${c.name} ${c.change24h?.toFixed(1)}`),
    });
    noKey(o);
  });
  it("sector + activity detection", async () => {
    const [s, a] = await Promise.all([
      detectSectorMoves(),
      detectUnusualActivity(),
    ]);
    log(
      "sector obs",
      s.map((o) => o.title),
    );
    log(
      "activity obs",
      a.map((o) => o.title),
    );
    for (const o of [...s, ...a])
      for (const m of o.metrics) expect(m.sources[0].retrievedAt).toBeTruthy();
  });
  it("derivatives overview + BTC detail", async () => {
    const d = await getDerivativesOverview(40);
    expect(d.summaries.length).toBeGreaterThan(10);
    const btc = d.summaries.find((s) => s.id === "bitcoin")!;
    log("btc deriv", {
      oi: btc.openInterestUsd,
      oi24: btc.oiChange24hPct,
      f: btc.fundingPct,
      fw: btc.oiWeightedFundingPct,
      venues: btc.venueCount,
      aggVol: btc.derivativesVolume24hUsd,
      tickerVol: btc.tickerVolume24hUsd,
      regime: btc.regime,
      d2s: btc.derivToSpotVolume,
    });
    log(
      "deriv obs",
      d.observations.map(
        (o) => `${o.severity} ${o.title} (${o.confidence.level})`,
      ),
    );
    log("tickers", { tickers: d.tickerCount, underlyings: d.underlyingCount });
    const det = await getUnderlyingDetail("bitcoin");
    expect(det!.summary.venues.length).toBeGreaterThan(3);
    log("btc perf", det!.performance);
    noKey(d);
  });
  it("onchain discovery + signals", async () => {
    const p = await discoverPools({
      pool_created_hour_max: 72,
      reserve_in_usd_min: 20000,
    });
    log(
      "discover",
      p.pools
        .slice(0, 3)
        .map(
          (r) =>
            `${r.name} ${r.dex} res=${r.reserveUsd} age=${r.ageHours?.toFixed(1)}h`,
        ),
    );
    const s = await getSolanaPoolSignals();
    log(
      "pool signals",
      s.observations.map((o) => o.title),
    );
    expect(s.newPools.length).toBeGreaterThan(0);
  });
  it("token report (BONK)", async () => {
    const r = await buildTokenReport("solana", BONK);
    expect(r.token.symbol).toBeTruthy();
    log("token", {
      name: r.token.name,
      holders: r.ownership.find((m) => m.key === "holder_count")?.value,
      top10: r.ownership.find((m) => m.key === "top10")?.value,
      risk: r.risk.summary,
      pools: r.pools.length,
      missing: r.missing,
    });
    noKey(r);
  });
  it("token report for unknown address returns NOT_FOUND", async () => {
    await expect(
      buildTokenReport("solana", "11111111111111111111111111111112"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("liquidity", async () => {
    const c = await getCexLiquidity("solana");
    log(
      "cex sol",
      c.metrics.map((m) => `${m.label}=${m.value}`),
    );
    const s = await getLiquidityStressMonitor();
    log("stress", s.observations.map((o) => o.title).slice(0, 5));
    expect(c.venues.length).toBeGreaterThan(3);
  });
  it("research", async () => {
    const r = await researchCoin("solana");
    log("research sol", {
      cat: r.primaryCategory,
      comps: r.competitors.map((c) => c.symbol),
      perf: r.metrics
        .filter((m) => m.key.startsWith("perf"))
        .map((m) => m.value),
      conc: r.concentration.map((m) => `${m.key}=${m.value}`),
      dev: r.developments,
    });
    const cat = await researchCategory("meme-token");
    log(
      "category",
      cat?.metrics.map((m) => `${m.key}=${m.value?.toFixed?.(2)}`),
    );
    const cmp = await compareAssets(["bitcoin", "ethereum", "solana"], 30);
    log(
      "compare",
      cmp.series.map(
        (s) =>
          `${s.id} last=${s.points.at(-1)?.v?.toFixed(1)} vol=${s.volatility?.toFixed(0)}`,
      ),
    );
    noKey([r, cat, cmp]);
  });
});
