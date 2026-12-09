"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtNum, fmtPrice, fmtUsd } from "@/lib/format";

/**
 * Categorical series colours — fixed order, never cycled. Defined per theme in
 * globals.css (--series-1…6) and validated with the dataviz palette validator:
 * dark vs #0b1224 (worst CVD ΔE 11.1) and light vs #ffffff (worst CVD ΔE 12.0,
 * all >= 3:1). Same hue per slot in both themes, so identity is stable.
 */
export const SERIES = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
  "var(--series-5)",
  "var(--series-6)",
] as const;

/** Theme-aware chart chrome (resolved by CSS custom properties). */
export const CHART = {
  axis: "var(--color-subtle)",
  grid: "var(--color-border)",
  ref: "var(--color-border-strong)",
  cursor: "var(--color-muted)",
  ring: "var(--color-surface)",
} as const;

const AXIS = {
  stroke: CHART.axis,
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;
const GRID = (
  <CartesianGrid stroke={CHART.grid} strokeDasharray="0" vertical={false} />
);

function dateTick(t: number, spanDays: number) {
  const d = new Date(t);
  return spanDays <= 2
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function TooltipBox({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; value: string; color?: string }[];
}) {
  return (
    <div className="rounded-xl border border-border-strong bg-surface-2 px-3 py-2 text-xs shadow-xl shadow-black/20">
      <div className="mb-1 text-subtle">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            {r.color ? (
              <span
                className="h-0.5 w-3 rounded"
                style={{ background: r.color }}
              />
            ) : null}
            {r.label}
          </span>
          <span className="num font-medium text-fg">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Single-series time chart (price, market cap, OI…) with crosshair tooltip. */
export function TimeSeriesChart({
  data,
  valueKey = "v",
  label,
  format = "price",
  height = 240,
  color = SERIES[0],
}: {
  data: { t: number; [k: string]: number | null }[];
  valueKey?: string;
  label: string;
  format?: "price" | "usd" | "num" | "pct";
  height?: number;
  color?: string;
}) {
  const clean = data.filter((d) => typeof d[valueKey] === "number");
  if (clean.length < 2)
    return (
      <div className="grid h-40 place-items-center text-sm text-muted">
        Not enough data points to chart.
      </div>
    );
  const span = (clean.at(-1)!.t - clean[0].t) / 86_400_000;
  const f = (v: number) =>
    format === "usd"
      ? fmtUsd(v)
      : format === "num"
        ? fmtNum(v)
        : format === "pct"
          ? `${v.toFixed(2)}%`
          : fmtPrice(v);
  const gid = `g-${label.replace(/\W/g, "")}`;
  return (
    <div style={{ height }} role="img" aria-label={`${label} chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={clean}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {GRID}
          <XAxis
            dataKey="t"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(t) => dateTick(t, span)}
            minTickGap={48}
            {...AXIS}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={f}
            width={64}
            {...AXIS}
          />
          <Tooltip
            cursor={{
              stroke: CHART.cursor,
              strokeWidth: 1,
              strokeDasharray: "3 3",
            }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TooltipBox
                  title={new Date(payload[0].payload.t).toLocaleString("en-GB")}
                  rows={[{ label, value: f(payload[0].value as number) }]}
                />
              ) : null
            }
          />
          <Area
            type="monotone"
            dataKey={valueKey}
            stroke={color}
            strokeWidth={2}
            fill={`url(#${gid})`}
            dot={false}
            activeDot={{ r: 4, stroke: CHART.ring, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Multi-series indexed comparison (base = 100). One axis, legend + tooltip. */
export function IndexedChart({
  series,
  height = 300,
}: {
  series: {
    id: string;
    label: string;
    points: { t: number; v: number | null }[];
  }[];
  height?: number;
}) {
  const map = new Map<number, Record<string, number | null>>();
  // Align to the first series' timestamps (nearest-earlier match for others).
  const base = series[0]?.points ?? [];
  for (const p of base) map.set(p.t, { t: p.t });
  for (const s of series) {
    let j = 0;
    for (const p of base) {
      while (j + 1 < s.points.length && s.points[j + 1].t <= p.t) j++;
      const row = map.get(p.t)!;
      row[s.id] =
        s.points[j] && Math.abs(s.points[j].t - p.t) < 2 * 86_400_000
          ? s.points[j].v
          : null;
    }
  }
  const data = [...map.values()];
  if (data.length < 2)
    return (
      <div className="grid h-40 place-items-center text-sm text-muted">
        Not enough data points to chart.
      </div>
    );
  const span =
    ((data.at(-1)!.t as number) - (data[0].t as number)) / 86_400_000;
  return (
    <div>
      <ul
        className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
        aria-label="Legend"
      >
        {series.map((s, i) => (
          <li key={s.id} className="flex items-center gap-1.5">
            <span
              className="h-0.5 w-4 rounded"
              style={{ background: SERIES[i % SERIES.length] }}
            />
            {s.label}
          </li>
        ))}
      </ul>
      <div
        style={{ height }}
        role="img"
        aria-label="Indexed performance comparison chart"
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          >
            {GRID}
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t) => dateTick(t, span)}
              minTickGap={48}
              {...AXIS}
            />
            <YAxis domain={["auto", "auto"]} width={48} {...AXIS} />
            <ReferenceLine y={100} stroke={CHART.ref} />
            <Tooltip
              cursor={{
                stroke: CHART.cursor,
                strokeWidth: 1,
                strokeDasharray: "3 3",
              }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={new Date(payload[0].payload.t).toLocaleDateString(
                      "en-GB",
                    )}
                    rows={series.map((s, i) => {
                      const v = payload[0].payload[s.id];
                      return {
                        label: s.label,
                        value:
                          typeof v === "number"
                            ? `${(v - 100 >= 0 ? "+" : "") + (v - 100).toFixed(1)}%`
                            : "—",
                        color: SERIES[i % SERIES.length],
                      };
                    })}
                  />
                ) : null
              }
            />
            {series.map((s, i) => (
              <Line
                key={s.id}
                type="monotone"
                dataKey={s.id}
                stroke={SERIES[i % SERIES.length]}
                strokeWidth={2}
                dot={false}
                connectNulls
                activeDot={{ r: 4, stroke: CHART.ring, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Horizontal diverging bars for % changes (polarity), labelled with values. */
export function ChangeBars({
  rows,
  max,
}: {
  rows: { label: string; value: number | null; href?: string }[];
  max?: number;
}) {
  const m = max ?? Math.max(1, ...rows.map((r) => Math.abs(r.value ?? 0)));
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const v = r.value ?? 0;
        const w = `${Math.min(100, (Math.abs(v) / m) * 100) / 2}%`;
        return (
          <li
            key={r.label}
            className="grid grid-cols-[minmax(0,9rem)_1fr_4.5rem] items-center gap-3 text-xs"
          >
            <span className="truncate text-muted" title={r.label}>
              {r.href ? (
                <a href={r.href} className="hover:text-fg">
                  {r.label}
                </a>
              ) : (
                r.label
              )}
            </span>
            <span
              className="relative h-2 rounded bg-surface-3/40"
              title={`${r.label}: ${r.value?.toFixed(2) ?? "—"}%`}
            >
              <span className="absolute left-1/2 top-[-3px] h-[14px] w-px bg-border-strong" />
              <span
                className={`absolute top-0 h-2 rounded ${v >= 0 ? "bg-pos" : "bg-neg"}`}
                style={
                  v >= 0
                    ? { left: "50%", width: w }
                    : { right: "50%", width: w }
                }
              />
            </span>
            <span
              className={`num text-right font-medium ${v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-muted"}`}
            >
              {r.value === null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
