/**
 * Deterministic calculation primitives. Pure functions, no I/O, no AI.
 * Every function returns null when inputs are insufficient rather than
 * guessing — callers must surface "unavailable" to the user.
 */

export const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

/** Percentage change from `from` to `to`. null if from is 0/missing. */
export function pctChange(
  from: number | null | undefined,
  to: number | null | undefined,
): number | null {
  if (!isNum(from) || !isNum(to) || from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

/** Ratio a/b; null when b is 0 or missing. */
export function ratio(
  a: number | null | undefined,
  b: number | null | undefined,
): number | null {
  if (!isNum(a) || !isNum(b) || b === 0) return null;
  return a / b;
}

export function mean(xs: number[]): number | null {
  const v = xs.filter(isNum);
  if (!v.length) return null;
  return v.reduce((s, x) => s + x, 0) / v.length;
}

export function median(xs: number[]): number | null {
  const v = xs.filter(isNum).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

export function stdev(xs: number[]): number | null {
  const v = xs.filter(isNum);
  if (v.length < 2) return null;
  const m = v.reduce((s, x) => s + x, 0) / v.length;
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
}

/** Simple (arithmetic) returns between consecutive values, in %. */
export function returns(series: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < series.length; i++) {
    const r = pctChange(series[i - 1], series[i]);
    if (r !== null) out.push(r);
  }
  return out;
}

/**
 * Realised volatility of a price series, in %.
 * stdev of period log returns × sqrt(periodsPerYear) when annualise=true.
 */
export function realisedVolatility(
  prices: number[],
  periodsPerYear: number,
  annualise = true,
): number | null {
  const lr: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    if (
      isNum(prices[i]) &&
      isNum(prices[i - 1]) &&
      prices[i] > 0 &&
      prices[i - 1] > 0
    ) {
      lr.push(Math.log(prices[i] / prices[i - 1]));
    }
  }
  const sd = stdev(lr);
  if (sd === null) return null;
  return (annualise ? sd * Math.sqrt(periodsPerYear) : sd) * 100;
}

/** Maximum peak-to-trough drawdown in % (negative number). */
export function maxDrawdown(prices: number[]): number | null {
  const v = prices.filter(isNum);
  if (v.length < 2) return null;
  let peak = v[0];
  let worst = 0;
  for (const p of v) {
    if (p > peak) peak = p;
    const dd = peak > 0 ? (p - peak) / peak : 0;
    if (dd < worst) worst = dd;
  }
  return worst * 100;
}

/** Z-score of x against a sample. */
export function zScore(x: number, sample: number[]): number | null {
  const m = mean(sample);
  const sd = stdev(sample);
  if (m === null || sd === null || sd === 0) return null;
  return (x - m) / sd;
}

/** Percentile rank (0-100) of x within sample. */
export function percentileRank(x: number, sample: number[]): number | null {
  const v = sample.filter(isNum);
  if (!v.length) return null;
  const below = v.filter((s) => s < x).length;
  const equal = v.filter((s) => s === x).length;
  return ((below + 0.5 * equal) / v.length) * 100;
}

/** Herfindahl–Hirschman Index on shares (fractions summing to ≤ 1). 0..10000 scale. */
export function hhi(shares: number[]): number | null {
  const v = shares.filter((s) => isNum(s) && s >= 0);
  if (!v.length) return null;
  return v.reduce((s, x) => s + (x * 100) ** 2, 0);
}

/** Share of the top-n values in the total, %. */
export function topNShare(values: number[], n: number): number | null {
  const v = values.filter((x) => isNum(x) && x >= 0).sort((a, b) => b - a);
  const total = v.reduce((s, x) => s + x, 0);
  if (!v.length || total === 0) return null;
  return (v.slice(0, n).reduce((s, x) => s + x, 0) / total) * 100;
}

/** Volume-weighted mean (e.g. funding rate weighted by open interest). */
export function weightedMean(
  values: number[],
  weights: number[],
): number | null {
  let sw = 0;
  let s = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    const w = weights[i];
    if (isNum(v) && isNum(w) && w > 0) {
      s += v * w;
      sw += w;
    }
  }
  return sw > 0 ? s / sw : null;
}

/** Max/min spread in % across prices from different venues. */
export function crossMarketSpread(
  prices: number[],
): { spreadPct: number; min: number; max: number } | null {
  const v = prices.filter((p) => isNum(p) && p > 0);
  if (v.length < 2) return null;
  const min = Math.min(...v);
  const max = Math.max(...v);
  return { spreadPct: ((max - min) / min) * 100, min, max };
}

/** Value at the point closest to `msAgo` before the last point of a [ts,value] series. */
export function valueAgo(
  series: [number, number | null][],
  msAgo: number,
  toleranceMs = 2 * 86_400_000,
): number | null {
  if (!series.length) return null;
  const target = series[series.length - 1][0] - msAgo;
  let best: [number, number | null] | null = null;
  for (const pt of series) {
    if (pt[0] <= target) best = pt;
    else break;
  }
  // Allow the first point if it is only slightly after the target (series windows are inclusive approximations).
  if (!best && series[0][0] - target <= toleranceMs) best = series[0];
  return best && isNum(best[1]) ? best[1] : null;
}

/** Annualise a periodic funding rate (in %) given funding interval in hours. */
export function annualiseFunding(
  ratePct: number | null | undefined,
  intervalHours = 8,
): number | null {
  if (!isNum(ratePct)) return null;
  return ratePct * (24 / intervalHours) * 365;
}

export function clamp(x: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, x));
}
