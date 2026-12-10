/** Display formatting (isomorphic). Never invents values: null → "—". */

export const DASH = "—";
const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

export function fmtUsd(
  v: number | null | undefined,
  opts: { compact?: boolean; decimals?: number } = {},
): string {
  if (!isNum(v)) return DASH;
  const { compact = true } = opts;
  const a = Math.abs(v);
  if (compact && a >= 1e3) {
    const units: [number, string][] = [
      [1e12, "T"],
      [1e9, "B"],
      [1e6, "M"],
      [1e3, "K"],
    ];
    for (const [d, u] of units)
      if (a >= d)
        return `${v < 0 ? "-" : ""}$${(a / d).toFixed(a / d >= 100 ? 1 : 2)}${u}`;
  }
  return `${v < 0 ? "-" : ""}$${fmtPrice(a, opts.decimals)}`;
}

export function fmtPrice(
  v: number | null | undefined,
  decimals?: number,
): string {
  if (!isNum(v)) return DASH;
  if (decimals !== undefined)
    return v.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  const a = Math.abs(v);
  if (a >= 1000) return v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (a >= 1)
    return v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  if (a >= 0.01) return v.toLocaleString("en-US", { maximumFractionDigits: 4 });
  if (a === 0) return "0";
  // small prices: show 4 significant digits
  return v.toPrecision(4);
}

export function fmtPct(
  v: number | null | undefined,
  decimals = 2,
  sign = true,
): string {
  if (!isNum(v)) return DASH;
  return `${sign && v > 0 ? "+" : ""}${v.toFixed(decimals)}%`;
}

export function fmtNum(v: number | null | undefined, decimals = 0): string {
  if (!isNum(v)) return DASH;
  const a = Math.abs(v);
  if (a >= 1e9) return (v / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (a >= 1e4) return (v / 1e3).toFixed(1) + "K";
  return v.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

export function fmtRatio(v: number | null | undefined, decimals = 2): string {
  if (!isNum(v)) return DASH;
  return `${v.toFixed(decimals)}×`;
}

export function fmtRate(v: number | null | undefined): string {
  if (!isNum(v)) return DASH;
  return `${v > 0 ? "+" : ""}${v.toFixed(4)}%`;
}

export function fmtHours(v: number | null | undefined): string {
  if (!isNum(v)) return DASH;
  if (v < 1) return `${Math.round(v * 60)}m`;
  if (v < 48) return `${v.toFixed(1)}h`;
  return `${Math.round(v / 24)}d`;
}

export function timeAgo(
  iso: string | null | undefined,
  now = Date.now(),
): string {
  if (!iso) return DASH;
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 10) return "just now";
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

/** "in 3h 20m" / "in 12m" / "now" for a future time. */
export function timeUntil(
  iso: string | null | undefined,
  now = Date.now(),
): string {
  if (!iso) return DASH;
  const m = Math.round((Date.parse(iso) - now) / 60_000);
  if (m <= 0) return "now";
  if (m < 60) return `in ${m}m`;
  const h = Math.floor(m / 60);
  return `in ${h}h${m % 60 ? ` ${m % 60}m` : ""}`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return DASH;
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function shortAddr(a: string | null | undefined, n = 4): string {
  if (!a) return DASH;
  return a.length > 2 * n + 3 ? `${a.slice(0, n)}…${a.slice(-n)}` : a;
}

/** Metric keys that describe a change (signed, coloured) rather than a level such as dominance or a share. */
export function isChangeMetric(key: string): boolean {
  // Percentile ranks are levels (0–100), never signed changes.
  if (/percentile/.test(key)) return false;
  return /change|perf|rel_|return|delta|growth|basis|funding|weighted_24h|pnl/.test(
    key,
  );
}

export function formatMetric(
  value: number | null,
  unit: string,
  key?: string,
): string {
  switch (unit) {
    case "usd":
      return fmtUsd(value);
    case "pct":
      return fmtPct(value, 2, key === undefined ? true : isChangeMetric(key));
    case "rate_pct":
      return fmtRate(value);
    case "ratio":
      return fmtRatio(value);
    case "price":
      return isNum(value) ? `$${fmtPrice(value)}` : DASH;
    case "hours":
      return fmtHours(value);
    case "count":
      return fmtNum(value);
    default:
      return isNum(value) ? String(value) : DASH;
  }
}

export function toneOf(
  v: number | null | undefined,
): "pos" | "neg" | "neutral" {
  if (!isNum(v) || v === 0) return "neutral";
  return v > 0 ? "pos" : "neg";
}
