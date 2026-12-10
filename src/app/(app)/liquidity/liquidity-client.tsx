"use client";
import { Droplets, Info } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ObservationCard } from "@/components/tidal/observation-card";
import {
  HealthBadge,
  PoolTable,
  type PoolRowView,
} from "@/components/tidal/pool-table";
import {
  Attribution,
  EmptyState,
  ErrorState,
  Freshness,
  InfoTip,
  LoadingGrid,
  MetricTile,
  PageHeader,
  SectionTitle,
  SourceInspector,
} from "@/components/tidal/primitives";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtPrice, fmtUsd, timeAgo } from "@/lib/format";
import type { Metric, Observation, Source } from "@/lib/provenance";
import { useApi } from "@/lib/use-api";

interface Venue {
  exchange: string;
  exchangeId: string;
  pair: string;
  lastUsd: number | null;
  volumeUsd: number | null;
  spreadPct: number | null;
  depthUp2PctUsd: number | null;
  depthDown2PctUsd: number | null;
  trustScore: string | null;
  lastTradedAt: string | null;
}
interface Cex {
  coinId: string;
  venues: Venue[];
  metrics: Metric[];
  observations: Observation[];
  source: Source;
}

function ReservesVsDepth() {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-highlight/20 bg-highlight-soft p-4 text-sm">
      <Info className="mt-0.5 size-4 shrink-0 text-highlight" />
      <p className="text-muted">
        <span className="font-medium text-fg">
          Order-book depth and pool reserves are different things.
        </span>{" "}
        Exchange depth (±2%) is the USD needed to move a centralised order book
        by 2%. DEX pool reserves are the total value held in a pool — you cannot
        trade all of it at the displayed price. TIDAL never treats one as the
        other.
      </p>
    </div>
  );
}

const QUICK = [
  { id: "bitcoin", label: "BTC" },
  { id: "ethereum", label: "ETH" },
  { id: "solana", label: "SOL" },
  { id: "ripple", label: "XRP" },
  { id: "dogecoin", label: "DOGE" },
];

function CexPanel() {
  const [coin, setCoin] = useState("solana");
  const [draft, setDraft] = useState("");
  const { data, error, loading, refresh, refreshing } = useApi<Cex>(
    `/api/liquidity/cex/${coin}`,
  );
  const m = (k: string) => data?.metrics.find((x) => x.key === k);
  const maxDepth = Math.max(
    1,
    ...(data?.venues ?? []).map((v) =>
      Math.max(v.depthUp2PctUsd ?? 0, v.depthDown2PctUsd ?? 0),
    ),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <Button
              key={q.id}
              size="sm"
              variant={coin === q.id ? "accent" : "secondary"}
              onClick={() => setCoin(q.id)}
            >
              {q.label}
            </Button>
          ))}
        </div>
        <form
          className="flex gap-2 sm:ml-auto"
          onSubmit={(e) => {
            e.preventDefault();
            const v = draft.trim().toLowerCase();
            if (/^[a-z0-9-]{1,100}$/.test(v)) setCoin(v);
          }}
        >
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="CoinGecko id, e.g. chainlink"
            className="sm:w-60"
            aria-label="CoinGecko coin id"
          />
          <Button type="submit">Load</Button>
        </form>
        <Freshness
          at={data?.source.retrievedAt}
          onRefresh={() => void refresh()}
          refreshing={refreshing}
        />
      </div>
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={1} cols={4} /> : null}
      {data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <MetricTile metric={m("depth_up_total")} term="depth" />
            <MetricTile metric={m("depth_down_total")} term="depth" />
            <MetricTile metric={m("median_spread")} term="spread" />
            <MetricTile metric={m("cross_dispersion")} />
            <MetricTile metric={m("depth_imbalance")} />
          </div>
          {data.venues.length === 0 ? (
            <EmptyState
              title="No USD-quoted, non-stale markets found"
              description="CoinGecko returned no tickers that pass TIDAL's filters for this coin."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
                  <tr>
                    <th className="px-4 py-3 font-medium">Venue</th>
                    <th className="px-3 py-3 text-right font-medium">Price</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Volume 24h
                    </th>
                    <th className="px-3 py-3 text-right font-medium">Spread</th>
                    <th className="w-64 px-3 py-3 font-medium">
                      Depth −2% · +2%
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      Last trade
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.venues.map((v) => (
                    <tr
                      key={`${v.exchangeId}-${v.pair}`}
                      className="bg-surface/40"
                    >
                      <td className="px-4 py-2.5">
                        {v.exchange}{" "}
                        <span className="text-xs text-subtle">{v.pair}</span>
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {v.lastUsd === null ? "—" : `$${fmtPrice(v.lastUsd)}`}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {fmtUsd(v.volumeUsd)}
                      </td>
                      <td className="num px-3 py-2.5 text-right">
                        {v.spreadPct === null
                          ? "—"
                          : `${v.spreadPct.toFixed(3)}%`}
                      </td>
                      <td className="px-3 py-2.5">
                        <div
                          className="grid grid-cols-2 items-center gap-0.5"
                          title={`−2%: ${fmtUsd(v.depthDown2PctUsd)} · +2%: ${fmtUsd(v.depthUp2PctUsd)}`}
                        >
                          <div className="flex justify-end">
                            <span
                              className="h-2 rounded-l bg-highlight/70"
                              style={{
                                width: `${((v.depthDown2PctUsd ?? 0) / maxDepth) * 100}%`,
                              }}
                            />
                          </div>
                          <div>
                            <span
                              className="block h-2 rounded-r bg-accent/70"
                              style={{
                                width: `${((v.depthUp2PctUsd ?? 0) / maxDepth) * 100}%`,
                              }}
                            />
                          </div>
                          <span className="num text-right text-[10px] text-subtle">
                            {fmtUsd(v.depthDown2PctUsd)}
                          </span>
                          <span className="num text-[10px] text-subtle">
                            {fmtUsd(v.depthUp2PctUsd)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs text-subtle">
                        {v.lastTradedAt ? timeAgo(v.lastTradedAt) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-subtle">
            Source: /coins/{data.coinId}/tickers?depth=true.
            USD/USDT/USDC-quoted, non-stale, non-anomalous tickers, top 25 by
            volume. Depth is a snapshot and changes constantly.
          </p>
          {data.observations.length ? (
            <div className="space-y-3">
              {data.observations.map((o) => (
                <ObservationCard key={o.id} o={o} />
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

interface Stress {
  pools: (PoolRowView & { impact10k: number | null })[];
  observations: Observation[];
  reserveHistoryAvailable: boolean;
  source: Source;
  retrievedAt: string;
}

function StressPanel() {
  const { data, error, loading, refresh, refreshing } = useApi<Stress>(
    "/api/liquidity/stress",
    { refreshMs: 300_000 },
  );
  const router = useRouter();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-sm text-muted">
          Monitors Solana&apos;s trending and top pools for trading activity
          that is large relative to available liquidity, large moves in thin
          pools and reserve declines versus TIDAL&apos;s previous snapshots.
          Refreshes by polling every 5 minutes.
        </p>
        <Freshness
          at={data?.retrievedAt}
          onRefresh={() => void refresh()}
          refreshing={refreshing}
        />
      </div>
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={2} cols={1} /> : null}
      {data ? (
        <>
          {!data.reserveHistoryAvailable ? (
            <p className="rounded-xl border border-border bg-surface-2/50 p-3 text-xs text-muted">
              Reserve-decline detection needs at least two TIDAL snapshots taken
              15+ minutes apart. It will activate automatically as snapshots
              accumulate.
            </p>
          ) : null}
          <SectionTitle>Stress observations</SectionTitle>
          {data.observations.length ? (
            <div className="space-y-3">
              {data.observations.map((o) => (
                <ObservationCard key={o.id} o={o} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No liquidity stress detected"
              description="No monitored pool exceeds the stress thresholds right now."
            />
          )}
          <SectionTitle
            term="volume_to_reserve"
            right={
              <SourceInspector
                sources={[data.source]}
                methodology="Pools from /onchain/networks/solana/trending_pools and /top_pools. Volume / reserves = 24h volume ÷ reserve_in_usd. Major pairs (e.g. SOL/USDC) are excluded from stress rules."
              />
            }
          >
            Monitored pools (sorted by volume / reserves)
          </SectionTitle>
          <PoolTable
            pools={data.pools}
            compareHref={(p) =>
              `/liquidity?tab=compare&network=${p.network}&pools=${p.address}`
            }
          />
          <div className="flex justify-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                router.push(
                  `/liquidity?tab=compare&network=solana&pools=${data.pools
                    .slice(0, 4)
                    .map((p) => p.address)
                    .join(",")}`,
                )
              }
            >
              Compare the top 4
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}

interface Compare {
  pools: (PoolRowView & {
    impact: { k1: number | null; k10: number | null; k100: number | null };
    metrics: Metric[];
  })[];
  source: Source;
}

function ComparePanel({
  network: initialNetwork,
  pools: initialPools,
}: {
  network: string;
  pools: string;
}) {
  const [network, setNetwork] = useState(initialNetwork || "solana");
  const [draft, setDraft] = useState(initialPools.split(",").join("\n"));
  const [applied, setApplied] = useState(
    initialPools
      ? { network: initialNetwork || "solana", pools: initialPools }
      : null,
  );
  const url = applied
    ? `/api/liquidity/compare?network=${applied.network}&pools=${encodeURIComponent(applied.pools)}`
    : null;
  const { data, error, loading, refresh } = useApi<Compare>(url);
  const pct = (v: number | null) =>
    v === null ? "—" : `${v.toFixed(v < 1 ? 2 : 1)}%`;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-5">
          <form
            className="grid gap-3 md:grid-cols-[160px_1fr_auto] md:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              const list = draft
                .split(/[\s,]+/)
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 10);
              if (list.length) setApplied({ network, pools: list.join(",") });
            }}
          >
            <div>
              <Label>Network</Label>
              <Select
                value={network}
                onChange={(e) => setNetwork(e.target.value)}
              >
                <option value="solana">Solana</option>
                <option value="eth">Ethereum</option>
                <option value="base">Base</option>
                <option value="bsc">BNB Chain</option>
                <option value="arbitrum">Arbitrum</option>
              </Select>
            </div>
            <div>
              <Label>
                Pool addresses (up to 10, one per line or comma-separated)
              </Label>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-xs outline-none focus:border-highlight/60"
                placeholder="Pool addresses… (use 'compare' links in the stress monitor or token reports)"
              />
            </div>
            <Button type="submit" variant="primary">
              Compare
            </Button>
          </form>
        </CardContent>
      </Card>
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={1} cols={2} /> : null}
      {!applied ? (
        <EmptyState
          title="Choose pools to compare"
          description="Paste pool addresses, or use the compare links in the Stress Monitor and Token Investigation Reports."
        />
      ) : null}
      {data ? (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
              <tr>
                <th className="px-4 py-3 font-medium">Metric</th>
                {data.pools.map((p) => (
                  <th
                    key={p.id}
                    className="px-3 py-3 text-right font-medium normal-case"
                  >
                    <div className="text-fg">{p.name}</div>
                    <div className="text-[10px] text-subtle">{p.dex}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[
                [
                  "Reserves (USD)",
                  (p: Compare["pools"][number]) => fmtUsd(p.reserveUsd),
                ],
                [
                  "Volume 24h",
                  (p: Compare["pools"][number]) => fmtUsd(p.volume.h24),
                ],
                [
                  "Volume / reserves",
                  (p: Compare["pools"][number]) =>
                    p.volumeToReserve === null
                      ? "—"
                      : `${p.volumeToReserve.toFixed(2)}×`,
                ],
                [
                  "Price change 24h",
                  (p: Compare["pools"][number]) => pct(p.priceChange.h24),
                ],
                [
                  "Buys / sells 24h",
                  (p: Compare["pools"][number]) =>
                    `${p.tx24h.buys ?? "—"} / ${p.tx24h.sells ?? "—"}`,
                ],
                [
                  "Est. impact of $1K trade",
                  (p: Compare["pools"][number]) => pct(p.impact.k1),
                ],
                [
                  "Est. impact of $10K trade",
                  (p: Compare["pools"][number]) => pct(p.impact.k10),
                ],
                [
                  "Est. impact of $100K trade",
                  (p: Compare["pools"][number]) => pct(p.impact.k100),
                ],
              ].map(([label, fn]) => (
                <tr key={label as string} className="bg-surface/40">
                  <td className="px-4 py-2.5 text-muted">{label as string}</td>
                  {data.pools.map((p) => (
                    <td key={p.id} className="num px-3 py-2.5 text-right">
                      {(fn as (p: Compare["pools"][number]) => string)(p)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="bg-surface/40">
                <td className="px-4 py-2.5 text-muted">Liquidity health</td>
                {data.pools.map((p) => (
                  <td key={p.id} className="px-3 py-2.5 text-right">
                    <HealthBadge h={p.health} />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p className="border-t border-border px-4 py-3 text-[11px] text-subtle">
            Price impact is estimated with the constant-product formula (x·y=k)
            assuming half of reserves on each side. Concentrated-liquidity pools
            can behave very differently. <InfoTip term="price_impact" />
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function LiquidityClient() {
  const sp = useSearchParams();
  const initialTab = sp.get("tab") ?? (sp.get("pools") ? "compare" : "cex");
  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Droplets className="size-5" />}
        eyebrow="Intelligence"
        title="Liquidity Intelligence"
        description="How easily assets can actually be traded: centralised-exchange order-book depth and spreads, DEX pool stress, and side-by-side pool comparisons."
      />
      <ReservesVsDepth />
      <Tabs defaultValue={initialTab}>
        <TabsList>
          <TabsTrigger value="cex">Exchange depth</TabsTrigger>
          <TabsTrigger value="stress">Pool Stress Monitor</TabsTrigger>
          <TabsTrigger value="compare">Pool comparison</TabsTrigger>
        </TabsList>
        <TabsContent value="cex" className="mt-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  Centralised-exchange liquidity <InfoTip term="depth" />
                </CardTitle>
                <CardDescription>
                  ±2% order-book depth, spreads and cross-venue price
                  dispersion.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <CexPanel />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="stress" className="mt-4">
          <StressPanel />
        </TabsContent>
        <TabsContent value="compare" className="mt-4">
          <ComparePanel
            network={sp.get("network") ?? "solana"}
            pools={sp.get("pools") ?? ""}
          />
        </TabsContent>
      </Tabs>
      <Attribution className="mt-8" />
    </div>
  );
}
