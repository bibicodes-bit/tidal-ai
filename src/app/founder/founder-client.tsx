"use client";
import { Building2, Info, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DownloadButton, SaveReportButton } from "@/components/tidal/actions";
import { IndexedChart } from "@/components/tidal/charts";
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
  SectionTitle,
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
import { Input, Label, Select } from "@/components/ui/input";
import { fmtDateTime, fmtPct, fmtUsd, formatMetric } from "@/lib/format";
import { describeSource, type Metric, type Source } from "@/lib/provenance";
import { apiFetch, useApi } from "@/lib/use-api";

interface Founder {
  mode: "coin" | "onchain";
  coin: {
    id: string;
    name: string;
    symbol: string;
    image: string | null;
  } | null;
  token: {
    token: {
      name: string | null;
      symbol: string | null;
      address: string;
      network: string;
    };
    market: Metric[];
    liquidity: Metric[];
    ownership: Metric[];
    sources: Source[];
  } | null;
  research: {
    metrics: Metric[];
    relative: Metric[];
    concentration: Metric[];
    primaryCategory: { id: string; name: string } | null;
    competitors: {
      id: string;
      name: string;
      symbol: string;
      marketCap: number | null;
      volume24h: number | null;
      change7d: number | null;
      change30d: number | null;
    }[];
    sources: Source[];
    retrievedAt: string;
  } | null;
  liquidity: { metrics: Metric[]; source: Source } | null;
  comparison: {
    series: {
      id: string;
      points: { t: number; v: number | null }[];
      volatility: number | null;
      drawdown: number | null;
    }[];
    assets: {
      id: string;
      symbol: string;
      name: string;
      marketCap: number | null;
      volume24h: number | null;
      change7d: number | null;
      change30d: number | null;
    }[];
    methodology: string;
  } | null;
  /** Competitor addresses with no CoinGecko listing (listed-coin mode). */
  unlistedPeers?: string[];
  onchainPeers:
    | (
        | {
            address: string;
            name: string | null;
            symbol: string | null;
            fdvUsd: number | null;
            volume24hUsd: number | null;
            liquidityUsd: number | null;
          }
        | { address: string; error: string }
      )[]
    | null;
  position: Metric[];
  notes: string[];
}

function toMarkdown(r: Founder) {
  const name = r.coin?.name ?? r.token?.token.name ?? "Project";
  const t = (ms: Metric[]) =>
    ms
      .map(
        (m) =>
          `| ${m.label} | ${m.value === null ? "Unavailable" : formatMetric(m.value, m.unit, m.key)} | ${m.methodology} |`,
      )
      .join("\n");
  const all = [
    ...(r.research?.metrics ?? []),
    ...(r.research?.relative ?? []),
    ...(r.position ?? []),
    ...(r.liquidity?.metrics ?? []),
    ...(r.token?.market ?? []),
    ...(r.token?.liquidity ?? []),
  ];
  const sources = [
    ...(r.research?.sources ?? []),
    ...(r.token?.sources ?? []),
    ...(r.liquidity ? [r.liquidity.source] : []),
  ];
  return `# ${name} — Founder Intelligence Report

Generated ${fmtDateTime(new Date().toISOString())} by TIDAL · Data: CoinGecko

## Market position
| Metric | Value | Methodology |
|---|---|---|
${t(all)}

${
  r.research?.competitors.length
    ? `## Competitors\n| Project | Market cap | Volume 24h | 7d | 30d |\n|---|---|---|---|---|\n${r.research.competitors.map((c) => `| ${c.name} (${c.symbol}) | ${fmtUsd(c.marketCap)} | ${fmtUsd(c.volume24h)} | ${fmtPct(c.change7d)} | ${fmtPct(c.change30d)} |`).join("\n")}\n`
    : ""
}
## Scope and limitations
${r.notes.map((n) => `- ${n}`).join("\n")}

## Sources
${sources.map((s) => `- ${describeSource(s)}`).join("\n")}
`;
}

function Picker() {
  const router = useRouter();
  // Start from the URL so a shared or reloaded report shows its own inputs.
  const sp = useSearchParams();
  const [mode, setMode] = useState<"coin" | "address">(
    sp.get("address") ? "address" : "coin",
  );
  const [q, setQ] = useState("");
  const [found, setRes] = useState<
    { id: string; name: string; symbol: string }[]
  >([]);
  const res = mode === "coin" && q.trim().length >= 2 ? found : [];
  const [network, setNetwork] = useState(sp.get("network") ?? "solana");
  const [addr, setAddr] = useState(sp.get("address") ?? "");
  const [peers, setPeers] = useState(
    (sp.get("peers") ?? "").split(",").filter(Boolean).join(", "),
  );
  useEffect(() => {
    if (mode !== "coin" || q.trim().length < 2) return;
    const t = setTimeout(
      () =>
        apiFetch<{ coins: { id: string; name: string; symbol: string }[] }>(
          `/api/search?q=${encodeURIComponent(q.trim())}`,
        )
          .then((r) => setRes(r.coins))
          .catch(() => setRes([])),
      250,
    );
    return () => clearTimeout(t);
  }, [q, mode]);
  const peerParam = peers
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 5)
    .join(",");

  return (
    <Card className="mb-6">
      <CardContent className="space-y-3 pt-5">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={mode === "coin" ? "accent" : "secondary"}
            onClick={() => setMode("coin")}
          >
            Listed project (CoinGecko id)
          </Button>
          <Button
            size="sm"
            variant={mode === "address" ? "accent" : "secondary"}
            onClick={() => setMode("address")}
          >
            Token contract address
          </Button>
        </div>
        {mode === "coin" ? (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search your project…"
              className="pl-9"
              aria-label="Search project"
            />
            {res.length ? (
              <div className="absolute left-0 right-0 top-11 z-30 rounded-2xl border border-border-strong bg-surface-2 py-2 shadow-2xl">
                {res.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="block w-full px-4 py-2 text-left text-sm hover:bg-surface-3"
                    onClick={() => {
                      setQ("");
                      router.push(
                        `/founder?coin=${c.id}${peerParam ? `&peers=${peerParam}` : ""}`,
                      );
                    }}
                  >
                    {c.name}{" "}
                    <span className="text-xs text-subtle">{c.symbol}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (addr.trim())
                router.push(
                  `/founder?network=${network}&address=${addr.trim()}${peerParam ? `&peers=${peerParam}` : ""}`,
                );
            }}
          >
            <Select
              value={network}
              onChange={(e) => setNetwork(e.target.value)}
              className="sm:w-36"
              aria-label="Network"
            >
              <option value="solana">Solana</option>
              <option value="eth">Ethereum</option>
              <option value="base">Base</option>
              <option value="bsc">BNB Chain</option>
              <option value="arbitrum">Arbitrum</option>
            </Select>
            <Input
              value={addr}
              onChange={(e) => setAddr(e.target.value)}
              placeholder="Token contract address"
              className="font-mono text-xs"
              aria-label="Token contract address"
            />
            <Button type="submit" variant="primary">
              Analyse
            </Button>
          </form>
        )}
        <div>
          <Label>
            {mode === "coin"
              ? "Optional: competitors to compare against — CoinGecko ids, comma-separated (up to 5)"
              : "Optional: competitors to compare against — token contract addresses on the same network, comma-separated (up to 5)"}
          </Label>
          <Input
            value={peers}
            onChange={(e) => setPeers(e.target.value)}
            aria-label="Competitors"
            placeholder={
              mode === "coin"
                ? "e.g. jupiter-exchange-solana, raydium"
                : "e.g. EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}

export function FounderClient() {
  const sp = useSearchParams();
  const qs = sp.toString();
  const has = sp.get("coin") || (sp.get("network") && sp.get("address"));
  const {
    data: r,
    error,
    loading,
    refresh,
    refreshing,
  } = useApi<Founder>(has ? `/api/founder?${qs}` : null);
  const name = r?.coin?.name ?? r?.token?.token.name ?? "Project";
  const m = (k: string) => r?.research?.metrics.find((x) => x.key === k);
  const label = (id: string) =>
    r?.comparison?.assets.find((a) => a.id === id)?.symbol ?? id;
  const chosenPeers = Boolean(sp.get("peers"));
  /** Rows for the comparison table: the project first, then its comparison set,
   *  in the order compared. Ids CoinGecko did not recognise are kept and flagged. */
  const compareRows = r?.comparison
    ? r.comparison.series.map((s) => {
        const a = r.comparison!.assets.find((x) => x.id === s.id);
        const last = [...s.points].reverse().find((p) => p.v !== null)?.v;
        return {
          id: s.id,
          asset: a ?? null,
          self: s.id === r.coin?.id,
          return1y: typeof last === "number" ? last - 100 : null,
          volatility: s.volatility,
          drawdown: s.drawdown,
        };
      })
    : null;

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Building2 className="size-5" />}
        eyebrow="Intelligence"
        title="Founder Intelligence"
        description="Understand your project's verifiable market position: valuation, liquidity, trading activity and performance against competitors — using market data only."
      />
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-highlight/20 bg-highlight-soft p-4 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-highlight" />
        TIDAL reports only what market data can verify. It does not report or
        estimate partnerships, product adoption, users or revenue.
      </div>
      <Picker />
      <ErrorState error={error} onRetry={() => void refresh()} />
      {!has ? (
        <EmptyState
          title="Choose a project to analyse"
          description="Search for a listed project or enter a token contract address. Competitors default to the largest projects in the same CoinGecko category."
        />
      ) : null}
      {loading ? <LoadingGrid rows={2} cols={4} /> : null}
      {r ? (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold">
              {name}{" "}
              {r.research?.primaryCategory ? (
                <span className="text-sm font-normal text-subtle">
                  · {r.research.primaryCategory.name}
                </span>
              ) : null}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Freshness
                at={r.research?.retrievedAt}
                onRefresh={() => void refresh()}
                refreshing={refreshing}
              />
              <SaveReportButton
                type="founder"
                title={`${name} founder report`}
                subject={r.coin?.id ?? r.token?.token.address ?? name}
                payload={r}
              />
              <DownloadButton
                filename={`tidal-${(r.coin?.id ?? "project").toLowerCase()}-founder.md`}
                build={() => toMarkdown(r)}
              />
            </div>
          </div>

          {r.mode === "coin" && r.research ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricTile
                  metric={m("market_cap")}
                  term="market_cap"
                  emphasis
                />
                <MetricTile metric={m("fdv")} term="fdv" emphasis />
                <MetricTile metric={m("volume_24h")} term="volume" emphasis />
                <MetricTile metric={m("turnover")} term="turnover" emphasis />
              </div>
              <div className="grid gap-6 lg:grid-cols-3">
                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>Position in category</CardTitle>
                      <CardDescription>
                        Percentile ranks among the category&apos;s top 100 coins
                        (100 = top).
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-1">
                    <MetricList
                      metrics={[...r.position, ...r.research.concentration]}
                    />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Performance</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-1">
                    <MetricList
                      metrics={[
                        ...r.research.metrics.filter(
                          (x) =>
                            x.key.startsWith("perf_") ||
                            ["vol_90d", "max_dd_1y"].includes(x.key),
                        ),
                        ...r.research.relative,
                      ]}
                    />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>Exchange liquidity</CardTitle>
                      <CardDescription>
                        Centralised order-book depth for USD-quoted markets.
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-1">
                    {r.liquidity ? (
                      <MetricList metrics={r.liquidity.metrics} />
                    ) : (
                      <p className="text-sm text-muted">
                        No centralised-exchange liquidity data.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>
              {r.comparison ? (
                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>
                        1-year performance vs competitors (indexed to 100)
                      </CardTitle>
                      <CardDescription>
                        {r.comparison.methodology}
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <IndexedChart
                      series={r.comparison.series.map((s) => ({
                        id: s.id,
                        label: label(s.id),
                        points: s.points,
                      }))}
                    />
                  </CardContent>
                </Card>
              ) : null}
              {compareRows ? (
                <section>
                  <SectionTitle>Competitor comparison</SectionTitle>
                  <p className="-mt-1 mb-3 text-xs text-muted">
                    {chosenPeers
                      ? "Your project and the competitors you chose."
                      : "Your project and the largest coins in its CoinGecko category (add your own competitors above)."}{" "}
                    Returns, volatility and drawdown are over 1 year from daily
                    prices.
                  </p>
                  <div className="overflow-x-auto rounded-2xl border border-border">
                    <table className="w-full min-w-[860px] text-sm">
                      <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
                        <tr>
                          <th className="px-4 py-3 font-medium">Project</th>
                          <th className="px-3 py-3 text-right font-medium">
                            Market cap
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            Volume 24h
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            7d
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            30d
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            1y return
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            1y volatility
                          </th>
                          <th className="px-4 py-3 text-right font-medium">
                            Max drawdown (1y)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {compareRows.map((c) => (
                          <tr
                            key={c.id}
                            className={
                              c.self ? "bg-highlight-soft/60" : "bg-surface/40"
                            }
                          >
                            <td className="px-4 py-2.5">
                              {c.asset ? (
                                <Link
                                  href={`/research?coin=${c.id}`}
                                  className="hover:text-highlight"
                                >
                                  {c.asset.name}{" "}
                                  <span className="text-xs text-subtle">
                                    {c.asset.symbol}
                                  </span>
                                </Link>
                              ) : (
                                <span>
                                  <span className="font-mono text-xs">
                                    {c.id}
                                  </span>{" "}
                                  <span className="text-xs text-warn">
                                    not found on CoinGecko
                                  </span>
                                </span>
                              )}
                              {c.self ? (
                                <Badge tone="info" className="ml-2">
                                  Your project
                                </Badge>
                              ) : null}
                            </td>
                            <td className="num px-3 py-2.5 text-right">
                              {fmtUsd(c.asset?.marketCap ?? null)}
                            </td>
                            <td className="num px-3 py-2.5 text-right">
                              {fmtUsd(c.asset?.volume24h ?? null)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <Change value={c.asset?.change7d ?? null} />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <Change value={c.asset?.change30d ?? null} />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <Change value={c.return1y} />
                            </td>
                            <td className="num px-3 py-2.5 text-right">
                              {fmtPct(c.volatility, 1, false)}
                            </td>
                            <td className="num px-4 py-2.5 text-right">
                              {fmtPct(c.drawdown, 1, false)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : null}
              {r.unlistedPeers?.length ? (
                <div className="rounded-2xl border border-warn/25 bg-warn-soft p-4 text-sm">
                  <div className="font-medium text-warn">
                    Not compared: no CoinGecko listing
                  </div>
                  <p className="mt-1 text-muted">
                    These competitor addresses are only traded onchain, so they
                    have no market-cap data to compare here. Open each
                    one&apos;s token report instead:
                  </p>
                  <ul className="mt-2 space-y-1">
                    {r.unlistedPeers.map((a) => (
                      <li key={a}>
                        <Link
                          href={`/memecoins/token/${sp.get("network") ?? "solana"}/${a}`}
                          className="font-mono text-xs text-highlight hover:underline"
                        >
                          {a}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}

          {r.mode === "onchain" && r.token ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Market & liquidity</CardTitle>
                </CardHeader>
                <CardContent className="pt-1">
                  <MetricList
                    metrics={[...r.token.market, ...r.token.liquidity]}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Peers (onchain)</CardTitle>
                </CardHeader>
                <CardContent>
                  {r.onchainPeers?.length ? (
                    <ul className="divide-y divide-border text-sm">
                      {r.onchainPeers.map((p) => (
                        <li key={p.address} className="py-2">
                          {"error" in p ? (
                            <span className="text-muted">
                              {p.address.slice(0, 10)}… — {p.error}
                            </span>
                          ) : (
                            <div className="flex justify-between gap-3">
                              <span>{p.symbol ?? p.address.slice(0, 8)}</span>
                              <span className="num text-xs text-muted">
                                FDV {fmtUsd(p.fdvUsd)} · Vol{" "}
                                {fmtUsd(p.volume24hUsd)} · Liq{" "}
                                {fmtUsd(p.liquidityUsd)}
                              </span>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">
                      Add competitor contract addresses above to compare. This
                      token is not listed on CoinGecko coin pages, so category
                      competitors are unavailable.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Scope and limitations</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1 pl-4 text-sm text-muted">
                {r.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      ) : null}
      <Attribution className="mt-8" />
    </div>
  );
}
