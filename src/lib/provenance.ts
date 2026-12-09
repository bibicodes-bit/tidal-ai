/**
 * Traceability primitives. Every important figure TIDAL shows is a `Metric`
 * that remembers where it came from and how it was calculated.
 * This module is isomorphic (safe for client and server).
 */

export type Unit =
  "usd" | "pct" | "count" | "ratio" | "rate_pct" | "price" | "hours" | "text";

export interface Source {
  /** CoinGecko endpoint path, e.g. "/derivatives/underlyings". */
  endpoint: string;
  /** Query params used (never includes the API key). */
  params?: Record<string, string>;
  /** CoinGecko asset id (e.g. "bitcoin"). */
  assetId?: string;
  network?: string;
  /** Pool or token address, where relevant. */
  address?: string;
  retrievedAt: string;
  /** Observation window the value refers to, e.g. "24h", "30d", "snapshot". */
  period?: string;
}

export interface Metric {
  key: string;
  label: string;
  value: number | null;
  unit: Unit;
  /** Where the original value(s) came from. Derived metrics may list several. */
  sources: Source[];
  /** How it was calculated. "Reported by CoinGecko" for raw values. */
  methodology: string;
  /** Original raw value(s) before any transformation. */
  raw?: unknown;
  /** Why value is null, if it is. */
  unavailableReason?: string;
}

export type Severity = "info" | "low" | "medium" | "high";

/** Confidence reflects evidence quality and data completeness — NOT a price forecast. */
export interface Confidence {
  level: "low" | "medium" | "high";
  score: number; // 0..1
  reasons: string[];
}

export interface Observation {
  id: string;
  ruleId: string;
  title: string;
  /** Display name/symbol of the asset, pool or sector. */
  asset: string;
  assetRef?: {
    kind: "coin" | "token" | "pool" | "category" | "market";
    id: string;
    network?: string;
  };
  category: "derivatives" | "onchain" | "liquidity" | "market" | "sector";
  severity: Severity;
  detectedAt: string;
  confidence: Confidence;
  /** Detection logic in plain language (the rule that fired). */
  detectionLogic: string;
  metrics: Metric[];
  explanation: string;
  monitorNext: string[];
  /** Human-readable source list (derived from metrics). */
  dataSources: string[];
}

export function rawMetric(
  key: string,
  label: string,
  value: unknown,
  unit: Unit,
  source: Source,
  methodology = "Reported by CoinGecko",
): Metric {
  const num = toNum(value);
  return {
    key,
    label,
    value: num,
    unit,
    sources: [source],
    methodology,
    raw: value,
    unavailableReason:
      num === null ? "Not provided by CoinGecko for this asset" : undefined,
  };
}

export function derivedMetric(
  key: string,
  label: string,
  value: number | null,
  unit: Unit,
  sources: Source[],
  methodology: string,
  raw?: unknown,
  unavailableReason?: string,
): Metric {
  const v = value === null || !Number.isFinite(value) ? null : value;
  return {
    key,
    label,
    value: v,
    unit,
    sources: dedupeSources(sources),
    methodology,
    raw,
    unavailableReason:
      v === null ? (unavailableReason ?? "Insufficient input data") : undefined,
  };
}

export function dedupeSources(sources: Source[]): Source[] {
  const seen = new Set<string>();
  return sources.filter((s) => {
    const k = `${s.endpoint}|${JSON.stringify(s.params ?? {})}|${s.assetId ?? ""}|${s.address ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function describeSource(s: Source): string {
  const bits = [`CoinGecko ${s.endpoint}`];
  if (s.assetId) bits.push(`asset=${s.assetId}`);
  if (s.network) bits.push(`network=${s.network}`);
  if (s.address) bits.push(`address=${s.address}`);
  if (s.period) bits.push(`period=${s.period}`);
  bits.push(`retrieved ${s.retrievedAt}`);
  return bits.join(" · ");
}

export function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
