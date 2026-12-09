/**
 * Configurable detection rules. Every alert TIDAL raises is produced by one
 * of these rules; thresholds live here (not in prompts) so detections are
 * reproducible and auditable. Override via TIDAL_RULES_JSON env (partial).
 */

export interface RuleThresholds {
  /** Positioning divergence: minimum |price Δ24h| (%) to consider. */
  divergencePriceMinPct: number;
  /** Positioning divergence: minimum |OI Δ24h| (%) to consider. */
  divergenceOiMinPct: number;
  /** OI expansion: OI Δ24h above this (%) is "unusual". */
  oiExpansionPct: number;
  /** OI expansion: minimum open interest (USD) for an asset to be considered. */
  oiMinUsd: number;
  /** Funding: |rate| per interval (%) considered elevated. */
  fundingElevatedPct: number;
  /** Funding: |rate| per interval (%) considered extreme. */
  fundingExtremePct: number;
  /** Funding dispersion: max-min across venues (pp) considered notable. */
  fundingDispersionPp: number;
  /** Basis: |basis| (%) considered notable for perpetuals. */
  basisNotablePct: number;
  /** Activity: 24h volume / market cap above this is unusual turnover. */
  turnoverUnusual: number;
  /** Sector: category Δ24h minus market Δ24h (pp) to flag out/underperformance. */
  sectorRelativePp: number;
  /** Sector: minimum category market cap (USD). */
  sectorMinMcapUsd: number;
  /** Onchain: minimum pool reserve (USD) to evaluate. */
  poolMinReserveUsd: number;
  /** Liquidity stress: 24h volume / reserve above this suggests thin liquidity vs activity. */
  poolVolumeToReserveStress: number;
  /** Liquidity stress: pool price move (%) considered large over 24h. */
  poolLargeMovePct: number;
  /** New pools: maximum age (hours). */
  newPoolMaxAgeHours: number;
  /** New pools: minimum reserve (USD) for a new pool to be surfaced. */
  newPoolMinReserveUsd: number;
  /** Spot spread: bid-ask spread (%) considered wide on a major venue. */
  spotSpreadWidePct: number;
  /** Cross-market: price dispersion across venues (%) considered notable. */
  crossMarketSpreadPct: number;
  /** Holder concentration: top-10 share (%) considered high. */
  top10ConcentrationHighPct: number;
}

export const DEFAULT_RULES: RuleThresholds = {
  divergencePriceMinPct: 2,
  divergenceOiMinPct: 3,
  oiExpansionPct: 10,
  oiMinUsd: 50_000_000,
  fundingElevatedPct: 0.03,
  fundingExtremePct: 0.1,
  fundingDispersionPp: 0.1,
  basisNotablePct: 0.5,
  turnoverUnusual: 0.5,
  sectorRelativePp: 5,
  sectorMinMcapUsd: 500_000_000,
  poolMinReserveUsd: 100_000,
  poolVolumeToReserveStress: 10,
  poolLargeMovePct: 25,
  newPoolMaxAgeHours: 24,
  newPoolMinReserveUsd: 50_000,
  spotSpreadWidePct: 0.5,
  crossMarketSpreadPct: 1,
  top10ConcentrationHighPct: 50,
};

export function getRules(): RuleThresholds {
  const raw =
    typeof process !== "undefined" ? process.env.TIDAL_RULES_JSON : undefined;
  if (!raw) return DEFAULT_RULES;
  try {
    const parsed = JSON.parse(raw) as Partial<RuleThresholds>;
    const out = { ...DEFAULT_RULES };
    for (const k of Object.keys(DEFAULT_RULES) as (keyof RuleThresholds)[]) {
      const v = parsed[k];
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return DEFAULT_RULES;
  }
}

/** Human-readable description of each rule (shown in UI next to alerts). */
export const RULE_DESCRIPTIONS: Record<string, (r: RuleThresholds) => string> =
  {
    "deriv.divergence.price_up_oi_down": (r) =>
      `Price Δ24h ≥ +${r.divergencePriceMinPct}% while aggregate open interest Δ24h ≤ −${r.divergenceOiMinPct}% (CoinGecko /derivatives/underlyings).`,
    "deriv.divergence.price_down_oi_up": (r) =>
      `Price Δ24h ≤ −${r.divergencePriceMinPct}% while aggregate open interest Δ24h ≥ +${r.divergenceOiMinPct}%.`,
    "deriv.aligned.price_up_oi_up": (r) =>
      `Price Δ24h ≥ +${r.divergencePriceMinPct}% and open interest Δ24h ≥ +${r.divergenceOiMinPct}%.`,
    "deriv.aligned.price_down_oi_down": (r) =>
      `Price Δ24h ≤ −${r.divergencePriceMinPct}% and open interest Δ24h ≤ −${r.divergenceOiMinPct}%.`,
    "deriv.oi_expansion": (r) =>
      `Aggregate open interest Δ24h ≥ +${r.oiExpansionPct}% on an underlying with OI ≥ $${(r.oiMinUsd / 1e6).toFixed(0)}M.`,
    "deriv.funding_extreme": (r) =>
      `Open-interest-weighted funding rate |rate| ≥ ${r.fundingElevatedPct}% per interval across perpetual venues.`,
    "deriv.funding_dispersion": (r) =>
      `Funding rates for the same underlying differ by ≥ ${r.fundingDispersionPp} percentage points across venues.`,
    "market.unusual_turnover": (r) =>
      `24h trading volume ≥ ${r.turnoverUnusual}× market capitalisation (top-250 coins).`,
    "sector.outperformance": (r) =>
      `Category market-cap Δ24h exceeds total-market Δ24h by ≥ ${r.sectorRelativePp} pp (categories ≥ $${(r.sectorMinMcapUsd / 1e6).toFixed(0)}M).`,
    "sector.underperformance": (r) =>
      `Category market-cap Δ24h trails total-market Δ24h by ≥ ${r.sectorRelativePp} pp.`,
    "onchain.new_pool": (r) =>
      `Solana pool created within ${r.newPoolMaxAgeHours}h with reserves ≥ $${(r.newPoolMinReserveUsd / 1e3).toFixed(0)}K.`,
    "liquidity.volume_vs_reserve": (r) =>
      `Pool 24h volume ≥ ${r.poolVolumeToReserveStress}× pool reserves (reserves ≥ $${(r.poolMinReserveUsd / 1e3).toFixed(0)}K).`,
    "liquidity.large_move_thin_pool": (r) =>
      `Pool price moved ≥ ${r.poolLargeMovePct}% in 24h while volume/reserve ratio is elevated.`,
    "liquidity.spot_spread_wide": (r) =>
      `Bid-ask spread ≥ ${r.spotSpreadWidePct}% on a top-volume spot venue.`,
    "liquidity.cross_market_dispersion": (r) =>
      `Last-trade prices for the same pair differ by ≥ ${r.crossMarketSpreadPct}% across top venues.`,
  };
