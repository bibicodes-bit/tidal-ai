"use client";
import { BookOpenCheck, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  DownloadButton,
  SaveReportButton,
  WatchButton,
} from "@/components/tidal/actions";
import {
  IndexedChart,
  SERIES,
  TimeSeriesChart,
} from "@/components/tidal/charts";
import {
  Attribution,
  Change,
  EmptyState,
  ErrorState,
  Freshness,
  LoadingGrid,
  MetricList,
  MetricTile,
  PageHeader,
  SourceInspector,
} from "@/components/tidal/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  fmtDateTime,
  fmtPct,
  fmtPrice,
  fmtUsd,
  formatMetric,
} from "@/lib/format";
import { describeSource, type Metric, type Source } from "@/lib/provenance";
import { apiFetch, useApi } from "@/lib/use-api";

interface AssetCard {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  price: number | null;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  marketCap: number | null;
  volume24h: number | null;
}
interface CoinResearch {
  coin: {
    id: string;
    name: string;
    symbol: string;
    image: string | null;
    categories: string[];
    description: string;
    genesisDate: string | null;
  };
  primaryCategory: { id: string; name: string } | null;
  metrics: Metric[];
  relative: Metric[];
  concentration: Metric[];
  competitors: AssetCard[];
  chart: {
    t: number;
    price: number | null;
    marketCap: number | null;
    volume: number | null;
  }[];
  btcChart: { t: number; price: number | null }[] | null;
  derivatives: {
    openInterestUsd: number | null;
    oiChange24hPct: number | null;
    fundingPct: number | null;
    source: Source;
  } | null;
  developments: string[];
  sources: Source[];
  retrievedAt: string;
}
interface CategoryResearch {
  category: { id: string; name: string; content: string | null };
  metrics: Metric[];
  coins: AssetCard[];
  leaders: AssetCard[];
  laggards: AssetCard[];
  sources: Source[];
  retrievedAt: string;
}

const TERMS: Record<string, string> = {
  market_cap: "market_cap",
  fdv: "fdv",
  volume_24h: "volume",
  turnover: "turnover",
  vol_90d: "volatility",
  max_dd_1y: "drawdown",
  rel_btc_30d: "relative_performance",
  rel_btc_1y: "relative_performance",
  rel_cat_30d: "relative_performance",
  hhi: "hhi",
  cat_hhi: "hhi",
  breadth_24h: "breadth",
  breadth_7d: "breadth",
  rel_market: "relative_performance",
};

function metricsTable(ms: Metric[]) {
  return ms
    .map(
      (m) =>
        `| ${m.label} | ${m.value === null ? "Unavailable" : formatMetric(m.value, m.unit, m.key)} | ${m.methodology} |`,
    )
    .join("\n");
}

export function coinMarkdown(r: CoinResearch) {
  return `# ${r.coin.name} (${r.coin.symbol}) — Research Report

Generated ${fmtDateTime(r.retrievedAt)} by TIDAL · Data: CoinGecko

## Key metrics
| Metric | Value | Methodology |
|---|---|---|
${metricsTable(r.metrics)}

## Relative performance
| Metric | Value | Methodology |
|---|---|---|
${metricsTable(r.relative)}

## Sector position${r.primaryCategory ? ` (${r.primaryCategory.name})` : ""}
| Metric | Value | Methodology |
|---|---|---|
${metricsTable(r.concentration)}

## Competitors (by market cap)
| Coin | Market cap | 7d | 30d |
|---|---|---|---|
${r.competitors.map((c) => `| ${c.name} (${c.symbol}) | ${fmtUsd(c.marketCap)} | ${fmtPct(c.change7d)} | ${fmtPct(c.change30d)} |`).join("\n")}

## Data-derived developments
${r.developments.map((d) => `- ${d}`).join("\n") || "- None"}

## Sources
${r.sources.map((s) => `- ${describeSource(s)}`).join("\n")}

_Not financial advice. CoinGecko does not provide news; developments above are derived from market data only._
`;
}

function SearchBox({
  onCoin,
  onCategory,
  placeholder = "Search a coin or sector…",
}: {
  onCoin: (id: string, label: string) => void;
  onCategory?: (id: string) => void;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  type Found = {
    coins: { id: string; name: string; symbol: string; thumb: string | null }[];
    categories: { id: string; name: string }[];
  };
  const [found, setRes] = useState<Found | null>(null);
  const res = q.trim().length >= 2 ? found : null;
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      apiFetch<Found>(`/api/search?q=${encodeURIComponent(q.trim())}`)
        .then(setRes)
        .catch(() => setRes(null));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
        aria-label={placeholder}
      />
      {res && (res.coins.length || res.categories.length) ? (
        <div className="absolute left-0 right-0 top-11 z-30 max-h-80 overflow-y-auto rounded-2xl border border-border-strong bg-surface-2 py-2 shadow-2xl">
          {res.coins.map((c) => (
            <button
              key={c.id}
              type="button"
              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-surface-3"
              onClick={() => {
                onCoin(c.id, c.symbol);
                setQ("");
                setRes(null);
              }}
            >
              {c.thumb ? (
                <img src={c.thumb} alt="" className="size-5 rounded-full" />
              ) : null}
              {c.name} <span className="text-xs text-subtle">{c.symbol}</span>
            </button>
          ))}
          {onCategory
            ? res.categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="block w-full px-4 py-2 text-left text-sm hover:bg-surface-3"
                  onClick={() => {
                    onCategory(c.id);
                    setQ("");
                    setRes(null);
                  }}
                >
                  <Badge tone="accent" className="mr-2">
                    Sector
                  </Badge>
                  {c.name}
                </button>
              ))
            : null}
        </div>
      ) : null}
    </div>
  );
}

function Methodology({ metrics }: { metrics: Metric[] }) {
  return (
    <details className="rounded-2xl border border-border bg-surface/60 p-4 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 font-medium">
        <BookOpenCheck className="size-4 text-accent" /> Methodology for every
        metric ({metrics.length})
      </summary>
      <dl className="mt-3 grid gap-3 md:grid-cols-2">
        {metrics.map((m) => (
          <div key={m.key}>
            <dt className="text-xs font-medium text-fg">{m.label}</dt>
            <dd className="text-xs text-muted">{m.methodology}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function CoinReport({ id }: { id: string }) {
  const {
    data: r,
    error,
    loading,
    refresh,
    refreshing,
  } = useApi<CoinResearch>(`/api/research/coin/${id}`);
  const [view, setView] = useState<"price" | "mcap" | "vsbtc">("price");
  const m = (k: string) => r?.metrics.find((x) => x.key === k);
  if (loading) return <LoadingGrid rows={2} cols={4} />;
  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!r) return null;

  const vsBtc =
    r.btcChart && r.chart.length
      ? [
          {
            id: r.coin.id,
            label: r.coin.symbol,
            points: indexSeries(r.chart.map((p) => ({ t: p.t, v: p.price }))),
          },
          {
            id: "bitcoin",
            label: "BTC",
            points: indexSeries(
              r.btcChart.map((p) => ({ t: p.t, v: p.price })),
            ),
          },
        ]
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {r.coin.image ? (
            <img src={r.coin.image} alt="" className="size-10 rounded-full" />
          ) : null}
          <div>
            <h2 className="text-lg font-semibold">
              {r.coin.name}{" "}
              <span className="text-sm font-normal text-subtle">
                {r.coin.symbol}
              </span>
            </h2>
            <div className="flex flex-wrap gap-1">
              {r.coin.categories.slice(0, 4).map((c) => (
                <Badge key={c}>{c}</Badge>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Freshness
            at={r.retrievedAt}
            onRefresh={() => void refresh()}
            refreshing={refreshing}
          />
          <WatchButton kind="coin" refId={r.coin.id} label={r.coin.symbol} />
          <SaveReportButton
            type="research"
            title={`${r.coin.name} research report`}
            subject={r.coin.id}
            payload={r}
          />
          <DownloadButton
            filename={`tidal-${r.coin.id}-research.md`}
            build={() => coinMarkdown(r)}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          metric={m("price")}
          emphasis
          change={m("change_24h")?.value}
        />
        <MetricTile metric={m("market_cap")} term="market_cap" emphasis />
        <MetricTile metric={m("volume_24h")} term="volume" emphasis />
        <MetricTile metric={m("fdv")} term="fdv" emphasis />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {view === "vsbtc"
              ? "Performance vs BTC (indexed to 100)"
              : view === "mcap"
                ? "Market cap — 1 year"
                : "Price — 1 year"}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
              <TabsList>
                <TabsTrigger value="price">Price</TabsTrigger>
                <TabsTrigger value="mcap">Market cap</TabsTrigger>
                {vsBtc && r.coin.id !== "bitcoin" ? (
                  <TabsTrigger value="vsbtc">vs BTC</TabsTrigger>
                ) : null}
              </TabsList>
            </Tabs>
            <SourceInspector
              sources={r.sources.filter((s) =>
                s.endpoint.includes("market_chart"),
              )}
              methodology="Daily series from /coins/{id}/market_chart?days=365."
            />
          </div>
        </CardHeader>
        <CardContent>
          {view === "vsbtc" && vsBtc ? (
            <IndexedChart series={vsBtc} />
          ) : (
            <TimeSeriesChart
              data={r.chart.map((p) => ({
                t: p.t,
                v: view === "mcap" ? p.marketCap : p.price,
              }))}
              label={view === "mcap" ? "Market cap" : "Price"}
              format={view === "mcap" ? "usd" : "price"}
              height={280}
            />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Performance & risk</CardTitle>
          </CardHeader>
          <CardContent className="pt-1">
            <MetricList
              metrics={r.metrics.filter(
                (x) =>
                  !["price", "market_cap", "volume_24h", "fdv"].includes(x.key),
              )}
              terms={TERMS}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Relative performance</CardTitle>
          </CardHeader>
          <CardContent className="pt-1">
            {r.relative.length ? (
              <MetricList metrics={r.relative} terms={TERMS} />
            ) : (
              <p className="text-sm text-muted">Unavailable.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Sector position</CardTitle>
              <CardDescription>
                {r.primaryCategory
                  ? r.primaryCategory.name
                  : "No specific CoinGecko category could be matched."}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-1">
            {r.concentration.length ? (
              <MetricList metrics={r.concentration} terms={TERMS} />
            ) : (
              <p className="text-sm text-muted">Unavailable.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Competitors</CardTitle>
              <CardDescription>
                Largest coins in the same CoinGecko category, by market cap.
              </CardDescription>
            </div>
            {r.primaryCategory ? (
              <Link
                href={`/research?category=${r.primaryCategory.id}`}
                className="text-xs text-highlight hover:underline"
              >
                Sector report →
              </Link>
            ) : null}
          </CardHeader>
          <CardContent>
            {r.competitors.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="text-left text-[11px] uppercase tracking-wide text-subtle">
                    <tr>
                      <th className="py-2 font-medium">Coin</th>
                      <th className="py-2 text-right font-medium">
                        Market cap
                      </th>
                      <th className="py-2 text-right font-medium">
                        Volume 24h
                      </th>
                      <th className="py-2 text-right font-medium">7d</th>
                      <th className="py-2 text-right font-medium">30d</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {r.competitors.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2">
                          <Link
                            href={`/research?coin=${c.id}`}
                            className="hover:text-highlight"
                          >
                            {c.name}{" "}
                            <span className="text-xs text-subtle">
                              {c.symbol}
                            </span>
                          </Link>
                        </td>
                        <td className="num py-2 text-right">
                          {fmtUsd(c.marketCap)}
                        </td>
                        <td className="num py-2 text-right">
                          {fmtUsd(c.volume24h)}
                        </td>
                        <td className="py-2 text-right">
                          <Change value={c.change7d} />
                        </td>
                        <td className="py-2 text-right">
                          <Change value={c.change30d} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No competitors found" />
            )}
            {r.competitors.length ? (
              <Link
                href={`/research?tab=compare&ids=${[r.coin.id, ...r.competitors.slice(0, 3).map((c) => c.id)].join(",")}`}
                className="mt-3 inline-block text-xs text-highlight hover:underline"
              >
                Compare with top 3 competitors →
              </Link>
            ) : null}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Derivatives presence</CardTitle>
              {r.derivatives ? (
                <SourceInspector
                  sources={[r.derivatives.source]}
                  methodology="From /derivatives/underlyings."
                />
              ) : null}
            </CardHeader>
            <CardContent className="text-sm">
              {r.derivatives ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted">Open interest</span>
                    <span className="num">
                      {fmtUsd(r.derivatives.openInterestUsd)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">OI change 24h</span>
                    <Change value={r.derivatives.oiChange24hPct} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Funding (aggregate)</span>
                    <span className="num">
                      {r.derivatives.fundingPct === null
                        ? "—"
                        : `${r.derivatives.fundingPct.toFixed(4)}%`}
                    </span>
                  </div>
                  <Link
                    href={`/perps/${r.coin.id}`}
                    className="inline-block pt-1 text-xs text-highlight hover:underline"
                  >
                    Full derivatives investigation →
                  </Link>
                </div>
              ) : (
                <p className="text-muted">
                  No perpetual-futures market for this coin on CoinGecko.
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent developments</CardTitle>
                <CardDescription>
                  Derived from market data. CoinGecko does not provide a news
                  feed, so TIDAL does not report news.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {r.developments.length ? (
                <ul className="list-disc space-y-1 pl-4 text-sm">
                  {r.developments.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">
                  Nothing notable in the data.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {r.coin.description ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>About {r.coin.name}</CardTitle>
              <CardDescription>
                Project description as listed on CoinGecko (not verified by
                TIDAL).
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-muted">
              {r.coin.description}…
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Methodology
        metrics={[...r.metrics, ...r.relative, ...r.concentration]}
      />
      <SourcesList sources={r.sources} />
    </div>
  );
}

function SourcesList({ sources }: { sources: Source[] }) {
  return (
    <div className="rounded-2xl border border-border bg-surface/60 p-4">
      <div className="mb-2 text-sm font-medium">Sources</div>
      <ul className="space-y-1 font-mono text-[11px] text-muted">
        {sources.map((s, i) => (
          <li key={i}>
            {describeSource(s)} · retrieved {fmtDateTime(s.retrievedAt)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function indexSeries(pts: { t: number; v: number | null }[]) {
  const base = pts.find((p) => typeof p.v === "number" && p.v)?.v ?? null;
  return pts.map((p) => ({
    t: p.t,
    v: base && typeof p.v === "number" ? (p.v / base) * 100 : null,
  }));
}

function CategoryReport({ id }: { id: string }) {
  const {
    data: r,
    error,
    loading,
    refresh,
    refreshing,
  } = useApi<CategoryResearch>(`/api/research/category/${id}`);
  const m = (k: string) => r?.metrics.find((x) => x.key === k);
  if (loading) return <LoadingGrid rows={2} cols={4} />;
  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!r) return null;
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">{r.category.name}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Freshness
            at={r.retrievedAt}
            onRefresh={() => void refresh()}
            refreshing={refreshing}
          />
          <WatchButton
            kind="category"
            refId={r.category.id}
            label={r.category.name}
          />
          <SaveReportButton
            type="research"
            title={`${r.category.name} sector report`}
            subject={r.category.id}
            payload={r}
          />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          metric={m("mcap")}
          term="market_cap"
          emphasis
          change={m("change_24h")?.value}
        />
        <MetricTile metric={m("volume_24h")} term="volume" emphasis />
        <MetricTile metric={m("breadth_7d")} term="breadth" emphasis />
        <MetricTile metric={m("top5")} term="hhi" emphasis />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Sector metrics</CardTitle>
          </CardHeader>
          <CardContent className="pt-1">
            <MetricList metrics={r.metrics} terms={TERMS} />
          </CardContent>
        </Card>
        {[
          ["Leaders (7d)", r.leaders],
          ["Laggards (7d)", r.laggards],
        ].map(([title, list]) => (
          <Card key={title as string}>
            <CardHeader>
              <CardTitle>{title as string}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border text-sm">
                {(list as AssetCard[]).map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between py-2"
                  >
                    <Link
                      href={`/research?coin=${c.id}`}
                      className="hover:text-highlight"
                    >
                      {c.name}{" "}
                      <span className="text-xs text-subtle">{c.symbol}</span>
                    </Link>
                    <Change value={c.change7d} />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Largest coins in this sector</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wide text-subtle">
              <tr>
                <th className="py-2 font-medium">Coin</th>
                <th className="py-2 text-right font-medium">Price</th>
                <th className="py-2 text-right font-medium">Market cap</th>
                <th className="py-2 text-right font-medium">24h</th>
                <th className="py-2 text-right font-medium">7d</th>
                <th className="py-2 text-right font-medium">30d</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {r.coins.map((c) => (
                <tr key={c.id}>
                  <td className="py-2">
                    <Link
                      href={`/research?coin=${c.id}`}
                      className="hover:text-highlight"
                    >
                      {c.name}{" "}
                      <span className="text-xs text-subtle">{c.symbol}</span>
                    </Link>
                  </td>
                  <td className="num py-2 text-right">${fmtPrice(c.price)}</td>
                  <td className="num py-2 text-right">{fmtUsd(c.marketCap)}</td>
                  <td className="py-2 text-right">
                    <Change value={c.change24h} />
                  </td>
                  <td className="py-2 text-right">
                    <Change value={c.change7d} />
                  </td>
                  <td className="py-2 text-right">
                    <Change value={c.change30d} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <Methodology metrics={r.metrics} />
      <SourcesList sources={r.sources} />
    </div>
  );
}

interface CompareResult {
  assets: AssetCard[];
  series: {
    id: string;
    source: Source | null;
    points: { t: number; v: number | null }[];
    volatility: number | null;
    drawdown: number | null;
  }[];
  methodology: string;
  source: Source;
  days: number;
}

function ComparePanel({ initial }: { initial: string[] }) {
  const [ids, setIds] = useState<string[]>(
    initial.length ? initial : ["bitcoin", "ethereum", "solana"],
  );
  const [days, setDays] = useState("90");
  const url =
    ids.length >= 2
      ? `/api/research/compare?ids=${ids.join(",")}&days=${days}`
      : null;
  const { data, error, loading, refresh } = useApi<CompareResult>(url);
  const label = (id: string) =>
    data?.assets.find((a) => a.id === id)?.symbol ?? id;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 pt-5 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {ids.map((id, i) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 py-1 pl-2.5 pr-1 text-xs"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ background: SERIES[i % SERIES.length] }}
                />
                {label(id)}
                <button
                  type="button"
                  onClick={() => setIds(ids.filter((x) => x !== id))}
                  className="rounded-full p-0.5 text-subtle hover:bg-surface-3 hover:text-fg"
                  aria-label={`Remove ${id}`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-1 gap-2">
            {ids.length < 6 ? (
              <SearchBox
                onCoin={(id) =>
                  setIds((x) => (x.includes(id) ? x : [...x, id]))
                }
                placeholder="Add a coin to compare…"
              />
            ) : (
              <span className="text-xs text-subtle">Maximum of 6 assets.</span>
            )}
            <Select
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-32"
              aria-label="Period"
            >
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="180">180 days</option>
              <option value="365">1 year</option>
            </Select>
          </div>
        </CardContent>
      </Card>
      {ids.length < 2 ? <EmptyState title="Add at least two assets" /> : null}
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={1} cols={2} /> : null}
      {data ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Indexed performance (start = 100)</CardTitle>
              <SourceInspector
                sources={data.series
                  .map((s) => s.source)
                  .filter((s): s is Source => Boolean(s))}
                methodology={data.methodology}
              />
            </CardHeader>
            <CardContent>
              <IndexedChart
                series={data.series.map((s) => ({
                  id: s.id,
                  label: label(s.id),
                  points: s.points,
                }))}
              />
            </CardContent>
          </Card>
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
                <tr>
                  <th className="px-4 py-3 font-medium">Asset</th>
                  <th className="px-3 py-3 text-right font-medium">
                    Return ({data.days}d)
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Volatility (ann.)
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Max drawdown
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Market cap
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    Volume 24h
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.series.map((s, i) => {
                  const a = data.assets.find((x) => x.id === s.id);
                  const last = s.points.at(-1)?.v;
                  return (
                    <tr key={s.id} className="bg-surface/40">
                      <td className="px-4 py-2.5">
                        <span
                          className="mr-2 inline-block size-2 rounded-full"
                          style={{ background: SERIES[i % SERIES.length] }}
                        />
                        <Link
                          href={`/research?coin=${s.id}`}
                          className="hover:text-highlight"
                        >
                          {a?.name ?? s.id}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Change
                          value={typeof last === "number" ? last - 100 : null}
                        />
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {fmtPct(s.volatility, 1, false)}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {fmtPct(s.drawdown, 1, false)}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {fmtUsd(a?.marketCap)}
                      </td>
                      <td className="num px-4 py-2.5 text-right">
                        {fmtUsd(a?.volume24h)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function ResearchClient() {
  const sp = useSearchParams();
  const router = useRouter();
  const coin = sp.get("coin");
  const category = sp.get("category");
  const tab = sp.get("tab") ?? (category ? "sector" : coin ? "coin" : "coin");
  const ids = (sp.get("ids") ?? "").split(",").filter(Boolean);

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Search className="size-5" />}
        eyebrow="Intelligence"
        title="Market Research"
        description="Evidence-backed reports on coins and sectors, asset comparisons and downloadable research — with the methodology behind every metric."
      />
      <div className="mb-6">
        <SearchBox
          onCoin={(id) => router.push(`/research?coin=${id}`)}
          onCategory={(id) => router.push(`/research?category=${id}`)}
        />
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) =>
          router.push(
            v === "compare"
              ? `/research?tab=compare${ids.length ? `&ids=${ids.join(",")}` : ""}`
              : v === "sector"
                ? `/research?category=${category ?? "layer-1"}`
                : `/research?coin=${coin ?? "bitcoin"}`,
          )
        }
      >
        <TabsList>
          <TabsTrigger value="coin">Coin report</TabsTrigger>
          <TabsTrigger value="sector">Sector report</TabsTrigger>
          <TabsTrigger value="compare">
            <Plus className="mr-1 inline size-3" />
            Compare
          </TabsTrigger>
        </TabsList>
        <TabsContent value="coin" className="mt-5">
          {coin ? (
            <CoinReport id={coin} />
          ) : (
            <EmptyState
              title="Search for a coin to generate a research report"
              action={
                <Button onClick={() => router.push("/research?coin=solana")}>
                  Try Solana
                </Button>
              }
            />
          )}
        </TabsContent>
        <TabsContent value="sector" className="mt-5">
          {category ? (
            <CategoryReport id={category} />
          ) : (
            <EmptyState title="Search for a sector" />
          )}
        </TabsContent>
        <TabsContent value="compare" className="mt-5">
          <ComparePanel initial={ids} />
        </TabsContent>
      </Tabs>
      <Attribution className="mt-8" />
    </div>
  );
}
