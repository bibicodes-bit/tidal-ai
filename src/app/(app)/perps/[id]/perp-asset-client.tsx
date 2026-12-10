"use client";
import { ArrowLeft, LineChart as LineIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { WatchButton, SaveReportButton } from "@/components/tidal/actions";
import { TimeSeriesChart } from "@/components/tidal/charts";
import { ObservationCard } from "@/components/tidal/observation-card";
import {
  Attribution,
  EmptyState,
  ErrorState,
  Freshness,
  LoadingGrid,
  MetricList,
  MetricTile,
  PageHeader,
  SectionTitle,
  SourceInspector,
} from "@/components/tidal/primitives";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { REGIME_COPY } from "@/lib/analytics/derivatives";
import { fmtPct, fmtPrice, fmtRate, fmtUsd } from "@/lib/format";
import type { Observation, Source } from "@/lib/provenance";
import { useApi } from "@/lib/use-api";
import type { SummaryRow } from "../perps-client";
import { RegimeBadge } from "../perps-client";

interface Venue {
  exchange: string;
  symbol: string;
  price: number | null;
  index: number | null;
  basisPct: number | null;
  spreadPct: number | null;
  fundingPct: number | null;
  openInterestUsd: number | null;
  volume24hUsd: number | null;
  lastTradedAt: string | null;
}
interface Detail {
  summary: SummaryRow & {
    venues: Venue[];
    fundingMinPct: number | null;
    fundingMaxPct: number | null;
    tickerVolume24hUsd: number | null;
    tickerOpenInterestUsd: number | null;
    spotVolume24hUsd: number | null;
  };
  observations: Observation[];
  performance: {
    change7d: number | null;
    change30d: number | null;
    volatility30dAnnualised: number | null;
    maxDrawdown30d: number | null;
  };
  chart: {
    prices: { t: number; price: number | null }[];
    volumes: { t: number; volume: number | null }[];
    source: Source;
  } | null;
  history: {
    t: string;
    openInterestUsd?: number | null;
    fundingPct?: number | null;
    price?: number | null;
  }[];
}

const TERMS: Record<string, string> = {
  open_interest: "open_interest",
  oi_change_24h: "oi_change",
  oi_change_1h: "oi_change",
  funding: "funding_rate",
  funding_oi_weighted: "funding_rate",
  funding_annualised: "funding_rate",
  basis_oi_weighted: "basis",
  turnover: "turnover",
};

export function PerpAssetClient() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, refresh, refreshing } = useApi<Detail>(
    `/api/derivatives/${id}`,
    { refreshMs: 300_000 },
  );
  const s = data?.summary;
  const m = (k: string) => s?.metrics.find((x) => x.key === k);
  const venues = useMemo(
    () =>
      [...(s?.venues ?? [])].sort(
        (a, b) => (b.openInterestUsd ?? 0) - (a.openInterestUsd ?? 0),
      ),
    [s],
  );
  const oiHistory = (data?.history ?? [])
    .filter((h) => typeof h.openInterestUsd === "number")
    .map((h) => ({ t: Date.parse(h.t), v: h.openInterestUsd as number }));
  const fundHistory = (data?.history ?? [])
    .filter((h) => typeof h.fundingPct === "number")
    .map((h) => ({ t: Date.parse(h.t), v: h.fundingPct as number }));

  return (
    <div className="animate-fade-up">
      <Link
        href="/perps"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" /> Perp Intelligence
      </Link>
      <PageHeader
        icon={<LineIcon className="size-5" />}
        eyebrow="Asset investigation"
        title={s ? `${s.name} (${s.symbol}) perpetuals` : "Loading…"}
        description={s ? REGIME_COPY[s.regime].text : undefined}
        actions={
          s ? (
            <>
              <Freshness
                at={m("open_interest")?.sources[0]?.retrievedAt}
                onRefresh={() => void refresh()}
                refreshing={refreshing}
              />
              <WatchButton
                kind="underlying"
                refId={s.id}
                label={`${s.symbol} perps`}
              />
              <SaveReportButton
                type="derivatives"
                title={`${s.symbol} derivatives investigation`}
                subject={s.name}
                payload={data}
              />
            </>
          ) : null
        }
      />
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={2} cols={4} /> : null}

      {s && data ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <RegimeBadge regime={s.regime} />
            {s.dataQuality.map((d) => (
              <span
                key={d.reason}
                className="rounded-full border border-warn/25 bg-warn-soft px-2 py-0.5 text-[11px] text-warn"
              >
                Data caveat: {d.reason}
              </span>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricTile
              metric={m("open_interest")}
              term="open_interest"
              emphasis
              change={s.oiChange24hPct}
            />
            <MetricTile
              metric={m("funding_oi_weighted")}
              term="funding_rate"
              emphasis
              hint={`Range ${fmtRate(s.fundingMinPct)} to ${fmtRate(s.fundingMaxPct)}`}
            />
            <MetricTile
              metric={m("price")}
              emphasis
              change={s.priceChange24hPct}
            />
            <MetricTile
              metric={m("turnover")}
              term="turnover"
              emphasis
              hint="Ticker volume ÷ ticker OI"
            />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Price — last 30 days</CardTitle>
                  <CardDescription>
                    7d {fmtPct(data.performance.change7d)} · 30d{" "}
                    {fmtPct(data.performance.change30d)} · 30d volatility{" "}
                    {fmtPct(data.performance.volatility30dAnnualised, 1, false)}{" "}
                    (annualised) · max drawdown{" "}
                    {fmtPct(data.performance.maxDrawdown30d, 1, false)}
                  </CardDescription>
                </div>
                {data.chart ? (
                  <SourceInspector
                    sources={[data.chart.source]}
                    methodology="Spot price from /coins/{id}/market_chart (hourly). Volatility = annualised std. dev. of hourly log returns; drawdown = largest peak-to-trough fall."
                  />
                ) : null}
              </CardHeader>
              <CardContent>
                {data.chart ? (
                  <TimeSeriesChart
                    data={data.chart.prices.map((p) => ({
                      t: p.t,
                      v: p.price,
                    }))}
                    label="Price"
                  />
                ) : (
                  <EmptyState title="Price history unavailable" />
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>All metrics</CardTitle>
              </CardHeader>
              <CardContent className="pt-1">
                <MetricList metrics={s.metrics} terms={TERMS} />
              </CardContent>
            </Card>
          </div>

          <Card className="mt-6">
            <CardHeader>
              <div>
                <CardTitle>Historical comparison (TIDAL snapshots)</CardTitle>
                <CardDescription>
                  CoinGecko does not provide historical open interest or
                  funding. TIDAL records a snapshot at most every 15 minutes
                  while the app is used or the monitor runs, so this history
                  grows over time.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {oiHistory.length < 2 ? (
                <EmptyState
                  title="Not enough history yet"
                  description={`${oiHistory.length} snapshot(s) recorded so far. Comparisons appear once TIDAL has captured at least two.`}
                />
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div>
                    <div className="mb-2 text-xs text-muted">
                      Open interest (USD)
                    </div>
                    <TimeSeriesChart
                      data={oiHistory}
                      label="Open interest"
                      format="usd"
                      height={200}
                    />
                  </div>
                  <div>
                    <div className="mb-2 text-xs text-muted">
                      OI-weighted funding (% per interval)
                    </div>
                    <TimeSeriesChart
                      data={fundHistory}
                      label="Funding"
                      format="pct"
                      height={200}
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <section className="mt-6">
            <SectionTitle term="perpetual">
              Venue breakdown ({venues.length} perpetual markets)
            </SectionTitle>
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
                  <tr>
                    <th className="px-4 py-3 font-medium">Venue</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Open interest
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      OI share
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      Funding
                    </th>
                    <th className="px-3 py-3 text-right font-medium">Basis</th>
                    <th className="px-3 py-3 text-right font-medium">Spread</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Volume 24h
                    </th>
                    <th className="px-4 py-3 text-right font-medium">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {venues.slice(0, 40).map((v) => (
                    <tr
                      key={`${v.exchange}-${v.symbol}`}
                      className="bg-surface/40"
                    >
                      <td className="px-4 py-2.5">
                        {v.exchange}{" "}
                        <span className="text-xs text-subtle">{v.symbol}</span>
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {fmtUsd(v.openInterestUsd)}
                      </td>
                      <td className="num px-3 py-2.5 text-right text-muted">
                        {s.tickerOpenInterestUsd && v.openInterestUsd
                          ? `${((v.openInterestUsd / s.tickerOpenInterestUsd) * 100).toFixed(1)}%`
                          : "—"}
                      </td>
                      <td
                        className={cn(
                          "num px-3 py-2.5 text-right",
                          (v.fundingPct ?? 0) > 0
                            ? "text-pos"
                            : (v.fundingPct ?? 0) < 0
                              ? "text-neg"
                              : "",
                        )}
                      >
                        {fmtRate(v.fundingPct)}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {v.basisPct === null
                          ? "—"
                          : `${v.basisPct.toFixed(3)}%`}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {v.spreadPct === null
                          ? "—"
                          : `${v.spreadPct.toFixed(3)}%`}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {fmtUsd(v.volume24hUsd)}
                      </td>
                      <td className="num px-4 py-2.5 text-right">
                        {v.price === null ? "—" : `$${fmtPrice(v.price)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-8">
            <SectionTitle>Observations</SectionTitle>
            {data.observations.length === 0 ? (
              <EmptyState
                title="No rules triggered for this asset"
                description="Price, open interest and funding are within TIDAL's detection thresholds (or open interest is below the $50M minimum for observations)."
              />
            ) : (
              <div className="space-y-3">
                {data.observations.map((o) => (
                  <ObservationCard key={o.id} o={o} defaultOpen />
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
      <p className="mt-6 text-xs text-subtle">
        Open interest is not a measure of long or short positioning. TIDAL does
        not estimate liquidation levels or events.
      </p>
      <Attribution className="mt-2" />
    </div>
  );
}
