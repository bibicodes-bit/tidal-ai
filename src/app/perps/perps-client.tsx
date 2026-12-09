"use client";
import {
  ArrowDownRight,
  ArrowUpRight,
  LineChart as LineIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { CHART, SERIES } from "@/components/tidal/charts";
import { ObservationCard } from "@/components/tidal/observation-card";
import {
  Attribution,
  Change,
  EmptyState,
  ErrorState,
  Freshness,
  InfoTip,
  LoadingGrid,
  PageHeader,
  SectionTitle,
  SourceInspector,
} from "@/components/tidal/primitives";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { cn } from "@/components/ui/cn";
import {
  REGIME_COPY,
  type PositioningRegime,
} from "@/lib/analytics/derivatives";
import { fmtPrice, fmtRate, fmtUsd } from "@/lib/format";
import type { Metric, Observation, Source } from "@/lib/provenance";
import { useApi } from "@/lib/use-api";

export interface SummaryRow {
  id: string;
  symbol: string;
  name: string;
  price: number | null;
  priceChange24hPct: number | null;
  openInterestUsd: number | null;
  oiChange1hPct: number | null;
  oiChange24hPct: number | null;
  fundingPct: number | null;
  oiWeightedFundingPct: number | null;
  oiWeightedBasisPct: number | null;
  turnover: number | null;
  derivToSpotVolume: number | null;
  venueCount: number;
  regime: PositioningRegime;
  metrics: Metric[];
  dataQuality: { reason: string; factor: number }[];
}
interface Overview {
  summaries: SummaryRow[];
  observations: Observation[];
  tickerCount: number;
  underlyingCount: number;
  sources: { underlyings: Source; tickers: Source; spot: Source | null };
  retrievedAt: string;
}

const QUADS: PositioningRegime[] = [
  "price_up_oi_up",
  "price_up_oi_down",
  "price_down_oi_up",
  "price_down_oi_down",
];
const QUAD_COLOR: Record<string, string> = {
  price_up_oi_up: SERIES[0],
  price_up_oi_down: SERIES[1],
  price_down_oi_up: SERIES[2],
  price_down_oi_down: SERIES[3],
};

export function RegimeBadge({ regime }: { regime: PositioningRegime }) {
  const c = REGIME_COPY[regime];
  return (
    <Badge
      tone={
        c.tone === "pos"
          ? "info"
          : c.tone === "neg"
            ? "neutral"
            : c.tone === "warn"
              ? "warn"
              : "neutral"
      }
    >
      {c.label}
    </Badge>
  );
}

function QuadrantChart({ rows }: { rows: SummaryRow[] }) {
  const pts = rows.filter(
    (r) => r.priceChange24hPct !== null && r.oiChange24hPct !== null,
  );
  const clamp = (v: number) => Math.max(-40, Math.min(40, v));
  return (
    <div>
      <ul
        className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
        aria-label="Legend"
      >
        {QUADS.map((q) => (
          <li key={q} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full"
              style={{ background: QUAD_COLOR[q] }}
            />
            {REGIME_COPY[q].label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-subtle" /> Within thresholds
        </li>
      </ul>
      <div
        className="h-80"
        role="img"
        aria-label="Scatter of 24h price change against 24h open-interest change"
      >
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 16, bottom: 18, left: 0 }}>
            <CartesianGrid stroke={CHART.grid} />
            <XAxis
              type="number"
              dataKey="x"
              name="Price Δ24h"
              unit="%"
              domain={[-40, 40]}
              stroke={CHART.axis}
              fontSize={11}
              tickLine={false}
              label={{
                value: "Price change 24h (%)",
                position: "insideBottom",
                offset: -10,
                fill: CHART.axis,
                fontSize: 11,
              }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="OI Δ24h"
              unit="%"
              domain={[-40, 40]}
              stroke={CHART.axis}
              fontSize={11}
              tickLine={false}
              width={48}
              label={{
                value: "OI change 24h (%)",
                angle: -90,
                position: "insideLeft",
                fill: CHART.axis,
                fontSize: 11,
              }}
            />
            <ZAxis type="number" dataKey="z" range={[40, 400]} />
            <ReferenceLine x={0} stroke={CHART.ref} />
            <ReferenceLine y={0} stroke={CHART.ref} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3", stroke: CHART.cursor }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const r = payload[0].payload.row as SummaryRow;
                return (
                  <div className="rounded-xl border border-border-strong bg-surface-2 px-3 py-2 text-xs shadow-xl">
                    <div className="font-semibold">
                      {r.name} ({r.symbol})
                    </div>
                    <div className="mt-1 text-muted">
                      Price Δ24h:{" "}
                      <span className="num text-fg">
                        {r.priceChange24hPct?.toFixed(2)}%
                      </span>
                    </div>
                    <div className="text-muted">
                      OI Δ24h:{" "}
                      <span className="num text-fg">
                        {r.oiChange24hPct?.toFixed(2)}%
                      </span>
                    </div>
                    <div className="text-muted">
                      Open interest:{" "}
                      <span className="num text-fg">
                        {fmtUsd(r.openInterestUsd)}
                      </span>
                    </div>
                    <div className="mt-1 text-subtle">
                      {REGIME_COPY[r.regime].label}
                    </div>
                  </div>
                );
              }}
            />
            <Scatter
              data={pts.map((r) => ({
                x: clamp(r.priceChange24hPct!),
                y: clamp(r.oiChange24hPct!),
                z: Math.log10(Math.max(1, r.openInterestUsd ?? 1)),
                row: r,
              }))}
              shape={(props: {
                cx?: number;
                cy?: number;
                size?: number;
                payload?: { row: SummaryRow };
              }) => {
                const r = props.payload!.row;
                const rad = Math.sqrt((props.size ?? 64) / Math.PI);
                return (
                  <a href={`/perps/${r.id}`} aria-label={`${r.symbol} details`}>
                    <circle
                      cx={props.cx}
                      cy={props.cy}
                      r={Math.max(4, rad)}
                      fill={QUAD_COLOR[r.regime] ?? CHART.axis}
                      fillOpacity={0.85}
                      stroke={CHART.ring}
                      strokeWidth={2}
                    />
                  </a>
                );
              }}
              isAnimationActive={false}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[11px] text-subtle">
        Point size ∝ log(open interest). Values beyond ±40% are pinned to the
        edge. Click a point to investigate.
      </p>
    </div>
  );
}

type SortKey = "oi" | "oiChange" | "funding" | "price" | "turnover";

export function PerpsClient() {
  const { data, error, loading, refresh, refreshing } = useApi<Overview>(
    "/api/derivatives?limit=80",
    { refreshMs: 300_000 },
  );
  const [q, setQ] = useState("");
  const [regime, setRegime] = useState("all");
  const [minOi, setMinOi] = useState("10000000");
  const [sort, setSort] = useState<SortKey>("oi");

  const rows = useMemo(() => {
    const r = (data?.summaries ?? []).filter(
      (s) =>
        (!q ||
          `${s.symbol} ${s.name}`.toLowerCase().includes(q.toLowerCase())) &&
        (regime === "all" ||
          (regime === "divergent"
            ? s.regime === "price_up_oi_down" || s.regime === "price_down_oi_up"
            : s.regime === regime)) &&
        (s.openInterestUsd ?? 0) >= Number(minOi),
    );
    const key = (s: SummaryRow) =>
      sort === "oi"
        ? (s.openInterestUsd ?? -Infinity)
        : sort === "oiChange"
          ? Math.abs(s.oiChange24hPct ?? 0)
          : sort === "funding"
            ? Math.abs(s.oiWeightedFundingPct ?? 0)
            : sort === "price"
              ? Math.abs(s.priceChange24hPct ?? 0)
              : (s.turnover ?? -Infinity);
    return [...r].sort((a, b) => key(b) - key(a));
  }, [data, q, regime, minOi, sort]);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        QUADS.map((qd) => [
          qd,
          (data?.summaries ?? []).filter(
            (s) => s.regime === qd && (s.openInterestUsd ?? 0) >= Number(minOi),
          ).length,
        ]),
      ),
    [data, minOi],
  );
  const divergent = rows.filter(
    (s) => s.regime === "price_up_oi_down" || s.regime === "price_down_oi_up",
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<LineIcon className="size-5" />}
        eyebrow="Intelligence"
        title="Perp Intelligence"
        description="Perpetual-futures positioning across venues: open interest, funding, basis and turnover, from CoinGecko /derivatives and /derivatives/underlyings. Open interest shows how much exposure exists — never whether it is long or short."
        actions={
          <Freshness
            at={data?.retrievedAt}
            onRefresh={() => void refresh()}
            refreshing={refreshing}
          />
        }
      />
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={2} cols={4} /> : null}

      {data ? (
        <>
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-border bg-surface/60 p-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by symbol or name…"
              className="sm:max-w-xs"
              aria-label="Filter assets"
            />
            <Select
              value={regime}
              onChange={(e) => setRegime(e.target.value)}
              className="sm:w-56"
              aria-label="Positioning regime"
            >
              <option value="all">All regimes</option>
              <option value="divergent">Divergent only</option>
              {[...QUADS, "neutral" as const].map((r) => (
                <option key={r} value={r}>
                  {REGIME_COPY[r].label}
                </option>
              ))}
            </Select>
            <Select
              value={minOi}
              onChange={(e) => setMinOi(e.target.value)}
              className="sm:w-44"
              aria-label="Minimum open interest"
            >
              <option value="0">Any open interest</option>
              <option value="10000000">OI ≥ $10M</option>
              <option value="50000000">OI ≥ $50M</option>
              <option value="250000000">OI ≥ $250M</option>
              <option value="1000000000">OI ≥ $1B</option>
            </Select>
            <Select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="sm:w-48"
              aria-label="Sort by"
            >
              <option value="oi">Sort: open interest</option>
              <option value="oiChange">Sort: |OI change 24h|</option>
              <option value="funding">Sort: |funding|</option>
              <option value="price">Sort: |price change 24h|</option>
              <option value="turnover">Sort: turnover</option>
            </Select>
            <span className="text-xs text-muted sm:ml-auto">
              {rows.length} of {data.underlyingCount} underlyings ·{" "}
              {data.tickerCount.toLocaleString()} tickers
            </span>
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-1.5">
                    Positioning Divergence Detector{" "}
                    <InfoTip term="divergence" />
                  </CardTitle>
                  <CardDescription>
                    24h price change vs 24h open-interest change for each
                    underlying. Divergent quadrants are top-left (price ↓, OI ↑)
                    and bottom-right (price ↑, OI ↓).
                  </CardDescription>
                </div>
                <SourceInspector
                  sources={[data.sources.underlyings]}
                  methodology="Each point uses price_change_percentage_24h and open_interest_change_percentage_24h from /derivatives/underlyings. Regime thresholds: |price Δ| ≥ 2% and |OI Δ| ≥ 3% (configurable)."
                />
              </CardHeader>
              <CardContent>
                <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                  {QUADS.map((qd) => (
                    <button
                      key={qd}
                      type="button"
                      onClick={() => setRegime(regime === qd ? "all" : qd)}
                      className={cn(
                        "rounded-xl border p-3 text-left transition-colors",
                        regime === qd
                          ? "border-highlight/60 bg-highlight-soft"
                          : "border-border bg-surface-2/50 hover:border-border-strong",
                      )}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-muted">
                        <span
                          className="size-2 rounded-full"
                          style={{ background: QUAD_COLOR[qd] }}
                        />
                        {qd.startsWith("price_up") ? (
                          <ArrowUpRight className="size-3" />
                        ) : (
                          <ArrowDownRight className="size-3" />
                        )}
                        {REGIME_COPY[qd].label}
                      </div>
                      <div className="num mt-1 text-xl font-semibold">
                        {counts[qd]}
                      </div>
                    </button>
                  ))}
                </div>
                <QuadrantChart rows={rows} />
              </CardContent>
            </Card>

            <div className="space-y-4">
              <SectionTitle>Divergent assets</SectionTitle>
              {divergent.length === 0 ? (
                <EmptyState
                  title="No divergences at current filters"
                  description="No underlying has price and open interest moving in opposite directions beyond the thresholds."
                />
              ) : (
                divergent.slice(0, 8).map((s) => (
                  <Link
                    key={s.id}
                    href={`/perps/${s.id}`}
                    className="block rounded-2xl border border-border bg-surface/80 p-4 hover:border-border-strong"
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold">
                        {s.symbol}{" "}
                        <span className="font-normal text-subtle">
                          {s.name}
                        </span>
                      </div>
                      <RegimeBadge regime={s.regime} />
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-muted">
                      <div>
                        Price 24h{" "}
                        <Change value={s.priceChange24hPct} className="block" />
                      </div>
                      <div>
                        OI 24h{" "}
                        <Change value={s.oiChange24hPct} className="block" />
                      </div>
                      <div>
                        OI{" "}
                        <span className="num block text-fg">
                          {fmtUsd(s.openInterestUsd)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-subtle">
                      {REGIME_COPY[s.regime].text}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>

          <section className="mt-6">
            <SectionTitle term="open_interest">All underlyings</SectionTitle>
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[880px] text-sm">
                <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
                  <tr>
                    <th className="px-4 py-3 font-medium">Asset</th>
                    <th className="px-3 py-3 text-right font-medium">Price</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Price 24h
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      Open interest
                    </th>
                    <th className="px-3 py-3 text-right font-medium">OI 24h</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Funding (OI-wtd)
                    </th>
                    <th className="px-3 py-3 text-right font-medium">Basis</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Turnover
                    </th>
                    <th className="px-4 py-3 font-medium">Regime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((s) => (
                    <tr
                      key={s.id}
                      className="bg-surface/40 hover:bg-surface-2/60"
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/perps/${s.id}`}
                          className="font-medium hover:text-highlight"
                        >
                          {s.symbol}
                        </Link>
                        <span className="ml-2 text-xs text-subtle">
                          {s.name}
                        </span>
                        {s.dataQuality.length ? (
                          <span
                            className="ml-2 text-[10px] text-warn"
                            title={s.dataQuality
                              .map((d) => d.reason)
                              .join("; ")}
                          >
                            data caveat
                          </span>
                        ) : null}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        ${fmtPrice(s.price)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Change value={s.priceChange24hPct} />
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {fmtUsd(s.openInterestUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Change value={s.oiChange24hPct} />
                      </td>
                      <td
                        className={cn(
                          "num px-3 py-2.5 text-right",
                          (s.oiWeightedFundingPct ?? 0) > 0
                            ? "text-pos"
                            : (s.oiWeightedFundingPct ?? 0) < 0
                              ? "text-neg"
                              : "",
                        )}
                      >
                        {fmtRate(s.oiWeightedFundingPct)}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {s.oiWeightedBasisPct === null
                          ? "—"
                          : `${s.oiWeightedBasisPct.toFixed(3)}%`}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {s.turnover === null
                          ? "—"
                          : `${s.turnover.toFixed(2)}×`}
                      </td>
                      <td className="px-4 py-2.5">
                        <RegimeBadge regime={s.regime} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-subtle">
              Funding is percent per funding interval (commonly 8h; varies by
              venue). Turnover = Σ perpetual ticker volume ÷ Σ ticker open
              interest. Basis = OI-weighted (contract − index) / index.
            </p>
          </section>

          <section className="mt-8">
            <SectionTitle>Derivatives observations</SectionTitle>
            {data.observations.length === 0 ? (
              <EmptyState title="No derivatives rules triggered" />
            ) : (
              <div className="space-y-3">
                {data.observations.slice(0, 20).map((o) => (
                  <ObservationCard key={o.id} o={o} />
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
      <p className="mt-6 text-xs text-subtle">
        TIDAL has no liquidation data source and never estimates liquidation
        levels or events.
      </p>
      <Attribution className="mt-2" />
    </div>
  );
}
