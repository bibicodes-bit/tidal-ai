"use client";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CircleHelp,
  ExternalLink,
  MessageSquareText,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  DownloadButton,
  SaveReportButton,
  WatchButton,
} from "@/components/tidal/actions";
import { TimeSeriesChart } from "@/components/tidal/charts";
import { PoolTable, type PoolRowView } from "@/components/tidal/pool-table";
import {
  Attribution,
  EmptyState,
  ErrorState,
  Freshness,
  LoadingGrid,
  MetricList,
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
import { cn } from "@/components/ui/cn";
import { describeSource, type Metric, type Source } from "@/lib/provenance";
import { fmtDateTime, formatMetric, shortAddr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

interface RiskFactor {
  id: string;
  label: string;
  status: "flag" | "caution" | "pass" | "unavailable";
  value: string;
  rule: string;
  why: string;
}
interface Report {
  token: {
    name: string | null;
    symbol: string | null;
    address: string;
    network: string;
    decimals: number | null;
    image: string | null;
    coingeckoId: string | null;
    description: string | null;
    websites: string[];
    twitter: string | null;
    telegram: string | null;
    categories: string[];
  };
  market: Metric[];
  liquidity: Metric[];
  ownership: Metric[];
  topHolders: {
    rank: number | null;
    address: string;
    label: string | null;
    percentage: number | null;
    valueUsd: number | null;
  }[];
  holderSeries: { t: string | number; holders: number }[];
  pools: (PoolRowView & { metrics: Metric[] })[];
  risk: {
    factors: RiskFactor[];
    flags: number;
    cautions: number;
    unavailable: number;
    summary: string;
  };
  observations: string[];
  missing: string[];
  sources: Source[];
  retrievedAt: string;
}

const STATUS = {
  flag: { icon: XCircle, cls: "text-neg", label: "Flag" },
  caution: { icon: AlertTriangle, cls: "text-warn", label: "Caution" },
  pass: { icon: CheckCircle2, cls: "text-pos", label: "Check passed" },
  unavailable: { icon: CircleHelp, cls: "text-subtle", label: "Unavailable" },
} as const;

const TERMS: Record<string, string> = {
  fdv: "fdv",
  market_cap: "market_cap",
  volume_24h: "volume",
  liquidity: "reserves",
  reserve: "reserves",
  holder_count: "holders",
  top10: "top10",
  fdv_to_liq: "fdv",
  vol_to_liq: "volume_to_reserve",
};

function toMarkdown(r: Report) {
  const sym = r.token.symbol ?? "Token";
  const ml = (ms: Metric[]) =>
    ms
      .map(
        (m) =>
          `| ${m.label} | ${m.value === null ? "Unavailable" : formatMetric(m.value, m.unit, m.key)} | ${m.methodology} |`,
      )
      .join("\n");
  return `# ${sym} — Token Investigation Report

Network: ${r.token.network}
Contract: \`${r.token.address}\`
Generated: ${fmtDateTime(r.retrievedAt)} by TIDAL (data: CoinGecko)

## Risk assessment
${r.risk.summary}

| Factor | Status | Value | Rule |
|---|---|---|---|
${r.risk.factors.map((f) => `| ${f.label} | ${f.status} | ${f.value} | ${f.rule} |`).join("\n")}

## Market activity
| Metric | Value | Methodology |
|---|---|---|
${ml(r.market)}

## Liquidity
| Metric | Value | Methodology |
|---|---|---|
${ml(r.liquidity)}

## Ownership
| Metric | Value | Methodology |
|---|---|---|
${ml(r.ownership)}

## Findings
${r.observations.map((o) => `- ${o}`).join("\n") || "- None"}

${r.missing.length ? `## Unavailable data\n${r.missing.map((m) => `- ${m}`).join("\n")}\n` : ""}
## Sources
${r.sources.map((s) => `- ${describeSource(s)}`).join("\n")}

_Passing checks does not mean a token is safe. This report is not financial advice._
`;
}

export function TokenReportClient() {
  const { network, address } = useParams<{
    network: string;
    address: string;
  }>();
  const {
    data: r,
    error,
    loading,
    refresh,
    refreshing,
  } = useApi<Report>(`/api/onchain/token/${network}/${address}`);
  const sym = r?.token.symbol ?? shortAddr(address, 4);
  const askQ = encodeURIComponent(
    `What should I know about the token ${address} on ${network}?`,
  );

  return (
    <div className="animate-fade-up">
      <Link
        href="/memecoins"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" /> Memecoin Radar
      </Link>
      <PageHeader
        icon={
          r?.token.image ? (
            <img src={r.token.image} alt="" className="size-5 rounded-full" />
          ) : (
            <ShieldAlert className="size-5" />
          )
        }
        eyebrow="Token Investigation Report"
        title={
          r
            ? `${r.token.name ?? "Unknown token"} (${sym})`
            : "Investigating token…"
        }
        description={`${network} · ${address}`}
        actions={
          r ? (
            <>
              <Freshness
                at={r.retrievedAt}
                onRefresh={() => void refresh()}
                refreshing={refreshing}
              />
              <WatchButton
                kind="token"
                refId={address}
                network={network}
                label={sym}
              />
              <SaveReportButton
                type="token"
                title={`${sym} token investigation`}
                subject={`${network}:${address}`}
                payload={r}
              />
              <DownloadButton
                filename={`tidal-${sym}-report.md`}
                build={() => toMarkdown(r)}
              />
            </>
          ) : null
        }
      />
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={2} cols={3} /> : null}

      {r ? (
        <div className="space-y-6">
          {/* Risk assessment */}
          <Card className="border-border-strong">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldAlert className="size-4 text-warn" /> Transparent risk
                  assessment
                </CardTitle>
                <CardDescription>
                  Each factor shows its value, the rule applied and why it
                  matters. TIDAL does not produce a single &quot;safety
                  score&quot; — and never labels a token as safe.
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Badge tone="neg">{r.risk.flags} flags</Badge>
                <Badge tone="warn">{r.risk.cautions} cautions</Badge>
                <Badge>{r.risk.unavailable} unavailable</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <p className="mb-4 rounded-xl bg-surface-2/60 p-3 text-sm leading-relaxed">
                {r.risk.summary}
              </p>
              <ul className="grid gap-3 md:grid-cols-2">
                {r.risk.factors.map((f) => {
                  const S = STATUS[f.status];
                  return (
                    <li
                      key={f.id}
                      className="rounded-xl border border-border bg-surface-2/40 p-3"
                    >
                      <div className="flex items-start gap-2">
                        <S.icon
                          className={cn("mt-0.5 size-4 shrink-0", S.cls)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-medium">
                              {f.label}
                            </span>
                            <span
                              className={cn("text-[11px] font-medium", S.cls)}
                            >
                              {S.label}
                            </span>
                          </div>
                          <div className="num mt-0.5 text-sm text-fg">
                            {f.value}
                          </div>
                          <div className="mt-1 text-xs text-muted">{f.why}</div>
                          <div className="mt-1 text-[11px] text-subtle">
                            Rule: {f.rule}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Token information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Network</span>
                  <span>{r.token.network}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Contract</span>
                  <span className="font-mono text-xs" title={r.token.address}>
                    {shortAddr(r.token.address, 6)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Decimals</span>
                  <span>{r.token.decimals ?? "—"}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">CoinGecko listing</span>
                  {r.token.coingeckoId ? (
                    <Link
                      href={`/research?coin=${r.token.coingeckoId}`}
                      className="text-highlight hover:underline"
                    >
                      {r.token.coingeckoId}
                    </Link>
                  ) : (
                    <span className="text-subtle">Not listed</span>
                  )}
                </div>
                {r.token.categories.length ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {r.token.categories.slice(0, 5).map((c) => (
                      <Badge key={c}>{c}</Badge>
                    ))}
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-3 pt-2 text-xs">
                  {r.token.websites.slice(0, 2).map((w) => (
                    <a
                      key={w}
                      href={w}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-highlight hover:underline"
                    >
                      Website <ExternalLink className="size-3" />
                    </a>
                  ))}
                  {r.token.twitter ? (
                    <a
                      href={`https://x.com/${r.token.twitter}`}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-highlight hover:underline"
                    >
                      X / Twitter <ExternalLink className="size-3" />
                    </a>
                  ) : null}
                  {r.token.telegram ? (
                    <a
                      href={`https://t.me/${r.token.telegram}`}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-highlight hover:underline"
                    >
                      Telegram <ExternalLink className="size-3" />
                    </a>
                  ) : null}
                </div>
                {r.token.description ? (
                  <p className="line-clamp-5 pt-2 text-xs leading-relaxed text-muted">
                    {r.token.description}
                  </p>
                ) : null}
                <p className="pt-1 text-[11px] text-subtle">
                  Links are reported by the project via CoinGecko and are not
                  verified by TIDAL.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Market activity</CardTitle>
              </CardHeader>
              <CardContent className="pt-1">
                <MetricList metrics={r.market} terms={TERMS} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Liquidity analysis</CardTitle>
              </CardHeader>
              <CardContent className="pt-1">
                <MetricList metrics={r.liquidity} terms={TERMS} />
                <p className="mt-2 text-[11px] text-subtle">
                  Reserves are the value held in pools, not executable depth.
                  Price impact estimates assume constant-product pools.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Ownership</CardTitle>
                  <CardDescription>
                    Holder counts are address counts. Large holders may be
                    pools, exchanges or locked contracts — check labels.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <MetricList metrics={r.ownership} terms={TERMS} />
                {r.holderSeries.length >= 2 ? (
                  <div className="mt-4">
                    <div className="mb-2 text-xs text-muted">
                      Holder count over time
                    </div>
                    <TimeSeriesChart
                      data={r.holderSeries.map((h) => ({
                        t: typeof h.t === "number" ? h.t : Date.parse(h.t),
                        v: h.holders,
                      }))}
                      label="Holders"
                      format="num"
                      height={180}
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Top holders</CardTitle>
              </CardHeader>
              <CardContent>
                {r.topHolders.length === 0 ? (
                  <EmptyState
                    title="Top holders unavailable"
                    description="CoinGecko did not return holder data for this token."
                  />
                ) : (
                  <ol className="divide-y divide-border text-sm">
                    {r.topHolders.map((h, i) => (
                      <li
                        key={h.address}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="w-5 text-xs text-subtle">
                            {h.rank ?? i + 1}
                          </span>
                          <span
                            className="truncate font-mono text-xs"
                            title={h.address}
                          >
                            {shortAddr(h.address, 5)}
                          </span>
                          {h.label ? (
                            <Badge tone="info">{h.label}</Badge>
                          ) : null}
                        </span>
                        <span className="num text-xs">
                          {h.percentage === null
                            ? "—"
                            : `${h.percentage.toFixed(2)}%`}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>

          <section>
            <SectionTitle term="pool">Pools ({r.pools.length})</SectionTitle>
            {r.pools.length ? (
              <PoolTable
                pools={r.pools}
                showToken={false}
                compareHref={(p) =>
                  `/liquidity?network=${p.network}&pools=${r.pools
                    .map((x) => x.address)
                    .slice(0, 4)
                    .join(",")}`
                }
              />
            ) : (
              <EmptyState title="No pools returned for this token" />
            )}
          </section>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Investigation findings</CardTitle>
                <CardDescription>
                  Deterministic statements computed from the data above.
                </CardDescription>
              </div>
              <Link
                href={`/ask?q=${askQ}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-accent/25 bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent-fg hover:bg-accent/20"
              >
                <MessageSquareText className="size-3.5" /> Ask TIDAL about this
                token
              </Link>
            </CardHeader>
            <CardContent>
              {r.observations.length ? (
                <ul className="list-disc space-y-1.5 pl-5 text-sm">
                  {r.observations.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No notable findings.</p>
              )}
              {r.missing.length ? (
                <div className="mt-4 rounded-xl border border-warn/25 bg-warn-soft p-3 text-xs text-warn">
                  <div className="font-medium">Unavailable data</div>
                  <ul className="mt-1 list-disc pl-4">
                    {r.missing.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sources</CardTitle>
              <SourceInspector
                sources={r.sources}
                methodology="Every section above is built from these CoinGecko onchain endpoints, retrieved at the times shown."
              />
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-xs text-muted">
                {r.sources.map((s, i) => (
                  <li key={i} className="font-mono">
                    {describeSource(s)}
                  </li>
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
