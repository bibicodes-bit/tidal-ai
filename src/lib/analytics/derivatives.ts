import type { DerivativeTicker, Underlying } from "../coingecko/schemas";
import {
  derivedMetric,
  rawMetric,
  type Metric,
  type Observation,
  type Severity,
  type Source,
} from "../provenance";
import { scoreConfidence } from "./confidence";
import { annualiseFunding, isNum, median, ratio, weightedMean } from "./math";
import { RULE_DESCRIPTIONS, type RuleThresholds } from "./rules";

/**
 * Derivatives analytics.
 *
 * Units (verified against CoinGecko responses and docs):
 *  - funding_rate: percent per funding interval (e.g. 0.01 = 0.01%). Interval varies by venue (commonly 8h).
 *  - basis (tickers): percent difference between contract price and index.
 *  - spread (tickers): bid-ask spread in percent.
 *  - open_interest / volume_24h: USD.
 *
 * Interpretation guard-rails (enforced in all generated text):
 *  - Open interest is the total number of open contracts. Every contract has a long and a short side,
 *    so OI is NEVER a measure of long vs short positioning.
 *  - TIDAL has no liquidation data source; it never claims liquidation levels or events.
 */

export interface VenueRow {
  exchange: string;
  exchangeId: string | null;
  symbol: string;
  contractType: string | null;
  price: number | null;
  index: number | null;
  basisPct: number | null;
  spreadPct: number | null;
  fundingPct: number | null;
  openInterestUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  lastTradedAt: string | null;
}

export interface UnderlyingSummary {
  id: string;
  symbol: string;
  name: string;
  price: number | null;
  priceChange24hPct: number | null;
  openInterestUsd: number | null;
  oiChange1hPct: number | null;
  oiChange24hPct: number | null;
  fundingPct: number | null;
  fundingAnnualisedPct: number | null;
  derivativesVolume24hUsd: number | null;
  /** From individual tickers (perpetuals only) */
  venues: VenueRow[];
  venueCount: number;
  oiWeightedFundingPct: number | null;
  fundingMinPct: number | null;
  fundingMaxPct: number | null;
  fundingPositiveShare: number | null;
  medianSpreadPct: number | null;
  oiWeightedBasisPct: number | null;
  tickerVolume24hUsd: number | null;
  tickerOpenInterestUsd: number | null;
  /** volume / OI: how many times OI turned over in 24h */
  turnover: number | null;
  spotVolume24hUsd: number | null;
  derivToSpotVolume: number | null;
  regime: PositioningRegime;
  metrics: Metric[];
  /** Deterministic data-quality caveats; each lowers observation confidence. */
  dataQuality: { reason: string; factor: number }[];
}

export type PositioningRegime =
  | "price_up_oi_up"
  | "price_up_oi_down"
  | "price_down_oi_up"
  | "price_down_oi_down"
  | "neutral"
  | "insufficient_data";

export const REGIME_COPY: Record<
  PositioningRegime,
  { label: string; tone: "pos" | "neg" | "warn" | "neutral"; text: string }
> = {
  price_up_oi_up: {
    label: "Rising price · rising OI",
    tone: "pos",
    text: "New contracts are being opened as price rises. This means additional exposure is entering the market; it does not by itself show whether that exposure is predominantly long or short, because every contract has both a buyer and a seller.",
  },
  price_up_oi_down: {
    label: "Rising price · falling OI",
    tone: "warn",
    text: "Price is rising while contracts are being closed. This combination is consistent with existing positions being reduced (for example, short positions being closed) rather than new exposure driving the move. Moves led by position closing can fade once that closing is complete — but the data alone cannot confirm which side closed.",
  },
  price_down_oi_up: {
    label: "Falling price · rising OI",
    tone: "warn",
    text: "Price is falling while open interest increases. This may reflect additional exposure entering the market, but the data alone cannot establish whether that exposure is predominantly long or short.",
  },
  price_down_oi_down: {
    label: "Falling price · falling OI",
    tone: "neg",
    text: "Price and open interest are both declining, which is consistent with positions being closed or reduced (de-leveraging). It does not identify which side is closing.",
  },
  neutral: {
    label: "No clear divergence",
    tone: "neutral",
    text: "Price and open-interest changes are within the detection thresholds.",
  },
  insufficient_data: {
    label: "Insufficient data",
    tone: "neutral",
    text: "CoinGecko did not provide enough price or open-interest data to classify positioning.",
  },
};

export function classifyRegime(
  priceChangePct: number | null | undefined,
  oiChangePct: number | null | undefined,
  r: Pick<RuleThresholds, "divergencePriceMinPct" | "divergenceOiMinPct">,
): PositioningRegime {
  if (!isNum(priceChangePct) || !isNum(oiChangePct)) return "insufficient_data";
  const pUp = priceChangePct >= r.divergencePriceMinPct;
  const pDn = priceChangePct <= -r.divergencePriceMinPct;
  const oUp = oiChangePct >= r.divergenceOiMinPct;
  const oDn = oiChangePct <= -r.divergenceOiMinPct;
  if (pUp && oUp) return "price_up_oi_up";
  if (pUp && oDn) return "price_up_oi_down";
  if (pDn && oUp) return "price_down_oi_up";
  if (pDn && oDn) return "price_down_oi_down";
  return "neutral";
}

const toNum = (v: unknown) =>
  v === null || v === undefined || v === ""
    ? null
    : Number.isFinite(Number(v))
      ? Number(v)
      : null;

export function tickerToVenue(t: DerivativeTicker): VenueRow {
  return {
    exchange: t.market,
    exchangeId: t.exchange_id ?? null,
    symbol: t.symbol,
    contractType: t.contract_type ?? null,
    // Some venues report a rounded "0.00" for very low-priced assets: treat as unavailable.
    price: (toNum(t.price) ?? 0) > 0 ? toNum(t.price) : null,
    index: toNum(t.index),
    basisPct: toNum(t.basis),
    spreadPct: toNum(t.spread),
    fundingPct: toNum(t.funding_rate),
    openInterestUsd: toNum(t.open_interest),
    volume24hUsd: toNum(t.volume_24h),
    priceChange24hPct: toNum(t.price_percentage_change_24h),
    lastTradedAt: isNum(t.last_traded_at)
      ? new Date(t.last_traded_at * 1000).toISOString()
      : null,
  };
}

/** Match tickers to an underlying by coin_id, falling back to index symbol. */
export function tickersFor(
  u: Underlying,
  tickers: DerivativeTicker[],
): DerivativeTicker[] {
  const sym = u.symbol.toUpperCase();
  return tickers.filter(
    (t) =>
      (t.contract_type ?? "perpetual") === "perpetual" &&
      !t.expired_at &&
      (t.coin_id
        ? t.coin_id === u.id
        : (t.index_id ?? "").toUpperCase() === sym),
  );
}

export function summariseUnderlying(
  u: Underlying,
  tickers: DerivativeTicker[],
  srcU: Source,
  srcT: Source,
  rules: RuleThresholds,
  spot?: {
    volume24hUsd: number | null;
    marketCapUsd?: number | null;
    source: Source;
  },
): UnderlyingSummary {
  const venues = tickersFor(u, tickers).map(tickerToVenue);
  // Funding statistics only from venues with meaningful open interest (≥ $1M) to avoid tiny-venue noise.
  const fund = venues
    .filter((v) => (v.openInterestUsd ?? 0) >= 1_000_000)
    .map((v) => v.fundingPct)
    .filter(isNum);
  const oiW = venues.map((v) => v.openInterestUsd ?? 0);
  const oiWeightedFunding = weightedMean(
    venues.map((v) => v.fundingPct as number),
    oiW,
  );
  const oiWeightedBasis = weightedMean(
    venues.map((v) => v.basisPct as number),
    oiW,
  );
  const tickerVol =
    venues.reduce((s, v) => s + (v.volume24hUsd ?? 0), 0) || null;
  const tickerOi =
    venues.reduce((s, v) => s + (v.openInterestUsd ?? 0), 0) || null;
  const spreads = venues.map((v) => v.spreadPct).filter(isNum);
  const usrc = { ...srcU, assetId: u.id };
  const tsrc = { ...srcT, assetId: u.id };

  // Turnover from perpetual tickers (the aggregate total_volume on /derivatives/underlyings can
  // differ materially from the sum of tickers; both are shown, ticker sums are used for ratios).
  const turnover = ratio(tickerVol, tickerOi);
  const derivToSpot = spot ? ratio(tickerVol, spot.volume24hUsd) : null;
  const regime = classifyRegime(
    u.price_change_percentage_24h,
    u.open_interest_change_percentage_24h,
    rules,
  );

  // Deterministic data-quality checks: implausible OI relative to spot size, single-venue dominance.
  const dataQuality: { reason: string; factor: number }[] = [];
  const oiToMcap = ratio(u.open_interest ?? null, spot?.marketCapUsd ?? null);
  if (isNum(oiToMcap) && oiToMcap > 1) {
    dataQuality.push({
      reason: `reported open interest is ${oiToMcap.toFixed(1)}× the asset's spot market cap, so venue-reported figures may be unreliable`,
      factor: oiToMcap > 3 ? 0.6 : 0.8,
    });
  }
  const topVenue = [...venues].sort(
    (a, b) => (b.openInterestUsd ?? 0) - (a.openInterestUsd ?? 0),
  )[0];
  const topShare =
    topVenue && tickerOi ? (topVenue.openInterestUsd ?? 0) / tickerOi : null;
  if (isNum(topShare) && topShare > 0.6 && venues.length > 1) {
    dataQuality.push({
      reason: `${topVenue.exchange} reports ${Math.round(topShare * 100)}% of open interest, so the aggregate largely reflects one venue`,
      factor: 0.85,
    });
  }

  const metrics: Metric[] = [
    rawMetric("price", "Price", u.current_price, "price", {
      ...usrc,
      period: "snapshot",
    }),
    rawMetric(
      "price_change_24h",
      "Price change 24h",
      u.price_change_percentage_24h,
      "pct",
      { ...usrc, period: "24h" },
    ),
    rawMetric(
      "open_interest",
      "Open interest (aggregate)",
      u.open_interest,
      "usd",
      { ...usrc, period: "snapshot" },
    ),
    rawMetric(
      "oi_change_1h",
      "Open interest change 1h",
      u.open_interest_change_percentage_1h,
      "pct",
      { ...usrc, period: "1h" },
    ),
    rawMetric(
      "oi_change_24h",
      "Open interest change 24h",
      u.open_interest_change_percentage_24h,
      "pct",
      { ...usrc, period: "24h" },
    ),
    rawMetric(
      "funding",
      "Funding rate (aggregate)",
      u.funding_rate,
      "rate_pct",
      { ...usrc, period: "current interval" },
    ),
    rawMetric(
      "deriv_volume",
      "Derivatives volume 24h (aggregate)",
      u.total_volume,
      "usd",
      { ...usrc, period: "24h" },
    ),
    derivedMetric(
      "funding_oi_weighted",
      "Funding rate (OI-weighted across perps)",
      oiWeightedFunding,
      "rate_pct",
      [tsrc],
      "Σ(funding_rate × open_interest) / Σ(open_interest) over unexpired perpetual tickers for this underlying.",
      { venues: fund.length },
    ),
    derivedMetric(
      "funding_annualised",
      "Funding (annualised, assumes 8h interval)",
      annualiseFunding(u.funding_rate, 8),
      "pct",
      [usrc],
      "Aggregate funding rate × 3 × 365. Assumes an 8-hour funding interval; some venues use 1h or 4h intervals.",
    ),
    derivedMetric(
      "basis_oi_weighted",
      "Basis (OI-weighted)",
      oiWeightedBasis,
      "pct",
      [tsrc],
      "Σ(basis × OI) / Σ(OI) over perpetual tickers; basis = contract price vs index, %.",
    ),
    derivedMetric(
      "median_spread",
      "Median bid-ask spread",
      median(spreads),
      "pct",
      [tsrc],
      "Median of per-venue bid-ask spread (%) across perpetual tickers.",
    ),
    derivedMetric(
      "turnover",
      "Volume / open interest (perps)",
      turnover,
      "ratio",
      [tsrc],
      "Σ perpetual ticker volume_24h ÷ Σ perpetual ticker open_interest.",
    ),
    derivedMetric(
      "ticker_volume",
      "Perpetual volume 24h (Σ tickers)",
      tickerVol,
      "usd",
      [tsrc],
      "Σ volume_24h over unexpired perpetual tickers for this underlying.",
    ),
    derivedMetric(
      "volume_discrepancy",
      "Aggregate ÷ ticker-sum volume",
      ratio(u.total_volume, tickerVol),
      "ratio",
      [usrc, tsrc],
      "CoinGecko's aggregate total_volume ÷ Σ perpetual ticker volume. Values far from 1 indicate the two sources measure volume differently (e.g. inclusion of dated futures or different venue coverage).",
    ),
  ];
  if (spot) {
    metrics.push(
      derivedMetric(
        "deriv_to_spot",
        "Derivatives / spot volume",
        derivToSpot,
        "ratio",
        [tsrc, spot.source],
        "Σ perpetual ticker volume_24h ÷ spot total_volume from /coins/markets.",
      ),
    );
  }

  return {
    id: u.id,
    symbol: u.symbol.toUpperCase(),
    name: u.name,
    price: u.current_price ?? null,
    priceChange24hPct: u.price_change_percentage_24h ?? null,
    openInterestUsd: u.open_interest ?? null,
    oiChange1hPct: u.open_interest_change_percentage_1h ?? null,
    oiChange24hPct: u.open_interest_change_percentage_24h ?? null,
    fundingPct: u.funding_rate ?? null,
    fundingAnnualisedPct: annualiseFunding(u.funding_rate, 8),
    derivativesVolume24hUsd: u.total_volume ?? null,
    venues,
    venueCount: venues.length,
    oiWeightedFundingPct: oiWeightedFunding,
    fundingMinPct: fund.length ? Math.min(...fund) : null,
    fundingMaxPct: fund.length ? Math.max(...fund) : null,
    fundingPositiveShare: fund.length
      ? fund.filter((f) => f > 0).length / fund.length
      : null,
    medianSpreadPct: median(spreads),
    oiWeightedBasisPct: oiWeightedBasis,
    tickerVolume24hUsd: tickerVol,
    tickerOpenInterestUsd: tickerOi,
    turnover,
    spotVolume24hUsd: spot?.volume24hUsd ?? null,
    derivToSpotVolume: derivToSpot,
    regime,
    metrics,
    dataQuality,
  };
}

function freshnessMinutes(venues: VenueRow[]): number | null {
  const ts = venues
    .map((v) => (v.lastTradedAt ? Date.parse(v.lastTradedAt) : NaN))
    .filter(Number.isFinite);
  if (!ts.length) return null;
  return (Date.now() - Math.max(...ts)) / 60000;
}

function pick(metrics: Metric[], keys: string[]) {
  return keys
    .map((k) => metrics.find((m) => m.key === k))
    .filter((m): m is Metric => Boolean(m));
}

const fmtPct = (v: number | null, d = 2) =>
  v === null ? "n/a" : `${v >= 0 ? "+" : ""}${v.toFixed(d)}%`;

/** Generate derivatives observations for one underlying. */
export function detectDerivatives(
  s: UnderlyingSummary,
  rules: RuleThresholds,
  now = new Date(),
): Observation[] {
  const out: Observation[] = [];
  const completenessCore =
    [
      s.priceChange24hPct,
      s.oiChange24hPct,
      s.openInterestUsd,
      s.fundingPct,
    ].filter(isNum).length / 4;
  const fresh = freshnessMinutes(s.venues);
  const sources = Array.from(
    new Set(
      s.metrics.flatMap((m) => m.sources.map((x) => `CoinGecko ${x.endpoint}`)),
    ),
  );
  if ((s.openInterestUsd ?? 0) < rules.oiMinUsd) return out; // ignore illiquid underlyings

  // 1. Positioning regimes
  if (s.regime !== "neutral" && s.regime !== "insufficient_data") {
    const divergent =
      s.regime === "price_up_oi_down" || s.regime === "price_down_oi_up";
    const ruleId = divergent
      ? `deriv.divergence.${s.regime}`
      : `deriv.aligned.${s.regime}`;
    const margin = Math.min(
      Math.abs(s.priceChange24hPct!) / rules.divergencePriceMinPct,
      Math.abs(s.oiChange24hPct!) / rules.divergenceOiMinPct,
    );
    // agreement: share of venues whose own 24h price change has the same sign as aggregate
    const pc = s.venues.map((v) => v.priceChange24hPct).filter(isNum);
    const agreement = pc.length
      ? pc.filter((p) => Math.sign(p) === Math.sign(s.priceChange24hPct!))
          .length / pc.length
      : null;
    const sev: Severity = divergent
      ? margin >= 2.5
        ? "high"
        : "medium"
      : margin >= 3
        ? "medium"
        : "low";
    const copy = REGIME_COPY[s.regime];
    out.push({
      id: `${ruleId}:${s.id}`,
      ruleId,
      title: `${s.symbol}: ${copy.label.toLowerCase()}`,
      asset: `${s.name} (${s.symbol})`,
      assetRef: { kind: "coin", id: s.id },
      category: "derivatives",
      severity: sev,
      detectedAt: now.toISOString(),
      confidence: scoreConfidence({
        penalties: s.dataQuality,
        completeness: completenessCore,
        sources: s.venueCount,
        agreement,
        freshnessMinutes: fresh,
        margin,
      }),
      detectionLogic: RULE_DESCRIPTIONS[ruleId]?.(rules) ?? ruleId,
      metrics: pick(s.metrics, [
        "price_change_24h",
        "oi_change_24h",
        "open_interest",
        "funding_oi_weighted",
        "deriv_volume",
      ]),
      explanation: `${s.symbol} price changed ${fmtPct(s.priceChange24hPct)} over 24h while aggregate open interest changed ${fmtPct(s.oiChange24hPct)}. ${copy.text}`,
      monitorNext: [
        "Whether open interest keeps moving in the same direction over the next few hours (1h OI change)",
        "Funding rate direction: persistent positive funding means longs pay shorts to keep perpetual prices near spot",
        "Spot volume relative to derivatives volume — moves led by spot buying differ from derivatives-led moves",
      ],
      dataSources: sources,
    });
  }

  // 2. Unusual OI expansion
  if (isNum(s.oiChange24hPct) && s.oiChange24hPct >= rules.oiExpansionPct) {
    const margin = s.oiChange24hPct / rules.oiExpansionPct;
    out.push({
      id: `deriv.oi_expansion:${s.id}`,
      ruleId: "deriv.oi_expansion",
      title: `Unusual open-interest expansion in ${s.symbol}`,
      asset: `${s.name} (${s.symbol})`,
      assetRef: { kind: "coin", id: s.id },
      category: "derivatives",
      severity: margin >= 2 ? "high" : "medium",
      detectedAt: now.toISOString(),
      confidence: scoreConfidence({
        penalties: s.dataQuality,
        completeness: completenessCore,
        sources: s.venueCount,
        freshnessMinutes: fresh,
        margin,
      }),
      detectionLogic: RULE_DESCRIPTIONS["deriv.oi_expansion"](rules),
      metrics: pick(s.metrics, [
        "oi_change_24h",
        "oi_change_1h",
        "open_interest",
        "price_change_24h",
        "turnover",
      ]),
      explanation: `Aggregate open interest for ${s.symbol} rose ${fmtPct(s.oiChange24hPct)} in 24h. More contracts are open than a day ago, meaning more total exposure (and potentially more leverage) is in the market. Open interest does not show whether this exposure is long or short.`,
      monitorNext: [
        "Funding rate: whether it moves away from neutral, indicating one side is paying to hold positions",
        "Whether price volatility increases — larger OI can amplify moves when positions are closed",
        "Whether the expansion is concentrated on one venue (see venue table)",
      ],
      dataSources: sources,
    });
  }

  // 3. Elevated / extreme funding
  const f = s.oiWeightedFundingPct ?? s.fundingPct;
  if (isNum(f) && Math.abs(f) >= rules.fundingElevatedPct) {
    const extreme = Math.abs(f) >= rules.fundingExtremePct;
    const share = s.fundingPositiveShare;
    const agreement = share === null ? null : f > 0 ? share : 1 - share;
    out.push({
      id: `deriv.funding_extreme:${s.id}`,
      ruleId: "deriv.funding_extreme",
      title: `${extreme ? "Extreme" : "Elevated"} ${f > 0 ? "positive" : "negative"} funding on ${s.symbol}`,
      asset: `${s.name} (${s.symbol})`,
      assetRef: { kind: "coin", id: s.id },
      category: "derivatives",
      severity: extreme ? "high" : "medium",
      detectedAt: now.toISOString(),
      confidence: scoreConfidence({
        penalties: s.dataQuality,
        completeness: completenessCore,
        sources: s.venueCount,
        agreement,
        freshnessMinutes: fresh,
        margin: Math.abs(f) / rules.fundingElevatedPct,
      }),
      detectionLogic: RULE_DESCRIPTIONS["deriv.funding_extreme"](rules),
      metrics: pick(s.metrics, [
        "funding_oi_weighted",
        "funding",
        "funding_annualised",
        "basis_oi_weighted",
        "open_interest",
      ]),
      explanation: `The open-interest-weighted funding rate for ${s.symbol} perpetuals is ${f.toFixed(4)}% per interval. ${
        f > 0
          ? "Positive funding means traders holding long perpetual positions are paying those holding shorts, which typically happens when perpetual prices trade above the index."
          : "Negative funding means traders holding short perpetual positions are paying those holding longs, which typically happens when perpetual prices trade below the index."
      } Funding describes the cost of holding positions; it does not reveal the size of long versus short exposure.`,
      monitorNext: [
        "Whether funding normalises toward zero",
        "Basis between perpetual and index price",
        "Open-interest changes alongside funding",
      ],
      dataSources: sources,
    });
  }

  // 4. Funding dispersion across venues
  if (isNum(s.fundingMinPct) && isNum(s.fundingMaxPct) && s.venueCount >= 5) {
    const disp = s.fundingMaxPct - s.fundingMinPct;
    if (disp >= rules.fundingDispersionPp) {
      const big = s.venues.filter((v) => (v.openInterestUsd ?? 0) >= 1_000_000);
      const hi = big.find((v) => v.fundingPct === s.fundingMaxPct);
      const lo = big.find((v) => v.fundingPct === s.fundingMinPct);
      out.push({
        id: `deriv.funding_dispersion:${s.id}`,
        ruleId: "deriv.funding_dispersion",
        title: `Funding rates diverge across venues for ${s.symbol}`,
        asset: `${s.name} (${s.symbol})`,
        assetRef: { kind: "coin", id: s.id },
        category: "derivatives",
        severity: disp >= rules.fundingDispersionPp * 3 ? "medium" : "low",
        detectedAt: now.toISOString(),
        confidence: scoreConfidence({
          penalties: s.dataQuality,
          completeness: 1,
          sources: s.venueCount,
          freshnessMinutes: fresh,
          margin: disp / rules.fundingDispersionPp,
          notes: [
            "Some venues use different funding intervals, which can exaggerate apparent dispersion",
          ],
        }),
        detectionLogic: RULE_DESCRIPTIONS["deriv.funding_dispersion"](rules),
        metrics: [
          derivedMetric(
            "funding_dispersion",
            "Funding range across venues",
            disp,
            "pct",
            s.metrics.find((m) => m.key === "funding_oi_weighted")?.sources ??
              [],
            "max(funding_rate) − min(funding_rate) over perpetual tickers with ≥ $1M open interest.",
            { max: hi?.exchange, min: lo?.exchange },
          ),
          ...pick(s.metrics, ["funding_oi_weighted"]),
        ],
        explanation: `Funding for ${s.symbol} ranges from ${s.fundingMinPct.toFixed(4)}% (${lo?.exchange ?? "?"}) to ${s.fundingMaxPct.toFixed(4)}% (${hi?.exchange ?? "?"}). Different venues are charging different costs to hold the same exposure, which can reflect venue-specific demand. Note that venues may use different funding intervals.`,
        monitorNext: [
          "Whether the dispersion persists across funding periods",
          "Which venues hold the most open interest",
        ],
        dataSources: sources,
      });
    }
  }
  return out;
}
