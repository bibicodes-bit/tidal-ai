"use client";
import {
  ArrowRight,
  Flame,
  History,
  LayoutDashboard,
  Radar,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ChangeBars } from "@/components/tidal/charts";
import { ObservationCard } from "@/components/tidal/observation-card";
import {
  Attribution,
  Change,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtPrice, fmtUsd, timeAgo } from "@/lib/format";
import type { Metric, Observation, Source } from "@/lib/provenance";
import { apiFetch, useApi } from "@/lib/use-api";
import { usePrefs } from "@/components/layout/prefs-context";

interface Card_ {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  price: number | null;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  marketCap: number | null;
  volume24h: number | null;
  high24h: number | null;
  low24h: number | null;
}
interface Overview {
  metrics: Metric[];
  fearGreed: { value: number; sentiment: string | null; source: Source } | null;
  dominance: { symbol: string; pct: number }[];
  majors: Card_[];
  majorsSource: Source;
  trending: {
    id: string;
    name: string;
    symbol: string;
    rank: number | null;
    thumb: string | null;
    price: number | null;
    change24h: number | null;
  }[];
  trendingSource: Source;
  leadingCategories: {
    id: string;
    name: string;
    change24h: number | null;
    relativeToMarket: number | null;
  }[];
  laggingCategories: {
    id: string;
    name: string;
    change24h: number | null;
    relativeToMarket: number | null;
  }[];
  categoriesSource: Source;
  retrievedAt: string;
}
interface Feed {
  observations: Observation[];
  generatedAt: string;
}

function Onboarding() {
  const { prefs, loaded, setPrefs } = usePrefs();
  const [busy, setBusy] = useState(false);
  if (!loaded || prefs.onboarded) return null;
  const choose = async (
    experience: "beginner" | "intermediate" | "advanced",
  ) => {
    setBusy(true);
    const r = await apiFetch<{ prefs: typeof prefs }>("/api/prefs", {
      method: "POST",
      body: JSON.stringify({
        experience,
        onboarded: true,
        showExplanations: experience !== "advanced",
      }),
    }).catch(() => null);
    if (r) setPrefs(r.prefs);
    setBusy(false);
  };
  return (
    <div className="mb-6 overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-accent-soft via-surface to-highlight-soft p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 size-5 text-accent" />
        <div className="flex-1">
          <h2 className="text-base font-semibold">Welcome to TIDAL</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            TIDAL turns CoinGecko market data into evidence-backed observations.
            Every number has a <span className="text-fg">Source</span> button
            showing where it came from and how it was calculated. Look for{" "}
            <span className="inline-flex translate-y-0.5">
              <InfoTip term="open_interest" />
            </span>{" "}
            icons for plain-language explanations.
          </p>
          <p className="mt-3 text-sm text-muted">
            How familiar are you with crypto markets?
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="accent"
              disabled={busy}
              onClick={() => choose("beginner")}
            >
              I&apos;m new — explain things
            </Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => choose("intermediate")}
            >
              I know the basics
            </Button>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => choose("advanced")}
            >
              I&apos;m experienced
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RecentInvestigations() {
  const { data } = useApi<{
    investigations: {
      id: string;
      type: string;
      subject: string;
      href: string;
      createdAt: string;
    }[];
  }>("/api/history");
  if (!data?.investigations.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-subtle" /> Your recent investigations
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {data.investigations.slice(0, 6).map((i) => (
            <li key={i.id}>
              <Link
                href={i.href}
                className="flex items-center justify-between gap-3 py-2 text-sm hover:text-highlight"
              >
                <span className="truncate">{i.subject}</span>
                <span className="shrink-0 text-xs text-subtle">
                  {timeAgo(i.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

interface AnalystSummary {
  latest: {
    id: string;
    createdAt: string;
    mode: "llm" | "deterministic";
    headline: string;
    summary: string;
    findings: { title: string; severity: "low" | "medium" | "high" }[];
  } | null;
  live: { startedAt: string } | null;
}

/** The autonomous analyst's latest briefing, front and centre. */
function AnalystCard() {
  const { data } = useApi<AnalystSummary>("/api/analyst", {
    refreshMs: 60_000,
  });
  if (!data) return null;
  const b = data.latest;
  return (
    <Link
      href="/analyst"
      className="group mt-6 block rounded-2xl border border-accent/25 bg-gradient-to-br from-accent-soft via-surface to-surface p-5 transition-colors hover:border-accent/50"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
        <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-accent-fg">
          <Radar className="size-3.5" /> AI Analyst
        </span>
        {data.live ? (
          <Badge tone="info">Investigating now…</Badge>
        ) : b ? (
          <>
            <Badge tone={b.mode === "llm" ? "accent" : "neutral"}>
              {b.mode === "llm" ? "AI briefing" : "Automated digest"}
            </Badge>
            <span>{timeAgo(b.createdAt)}</span>
          </>
        ) : null}
      </div>
      {b ? (
        <>
          <h2 className="mt-2 text-lg font-semibold leading-snug">
            {b.headline}
          </h2>
          {b.summary ? (
            <p className="mt-1 line-clamp-2 text-sm text-muted">{b.summary}</p>
          ) : null}
          {b.findings.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {b.findings.map((f, i) => (
                <li
                  key={i}
                  className="flex items-center gap-1.5 rounded-full border border-border bg-surface/70 px-2.5 py-1 text-xs"
                >
                  <span
                    className={
                      "size-1.5 rounded-full " +
                      (f.severity === "high"
                        ? "bg-neg"
                        : f.severity === "medium"
                          ? "bg-warn"
                          : "bg-highlight")
                    }
                  />
                  <span className="max-w-[18rem] truncate">{f.title}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">
          The AI Analyst reviews the market on a schedule and writes briefings
          here. Its first briefing is on the way.
        </p>
      )}
      <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-highlight">
        {b
          ? "Read the briefing and see how the agent worked"
          : "Open the AI Analyst"}{" "}
        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export function DashboardClient() {
  const ov = useApi<Overview>("/api/market/overview", { refreshMs: 120_000 });
  const feed = useApi<Feed>("/api/feed", { refreshMs: 300_000 });
  const d = ov.data;
  const metric = (k: string) => d?.metrics.find((m) => m.key === k);

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<LayoutDashboard className="size-5" />}
        eyebrow="Overview"
        title="Market dashboard"
        description="Don't just watch the market. Understand what is happening beneath it."
        actions={
          <Freshness
            at={d?.retrievedAt}
            onRefresh={() => void ov.refresh()}
            refreshing={ov.refreshing}
            staleAfterSec={300}
          />
        }
      />
      <Onboarding />
      <ErrorState error={ov.error} onRetry={() => void ov.refresh()} />

      {ov.loading ? (
        <LoadingGrid rows={1} cols={4} />
      ) : d ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricTile
            metric={metric("total_mcap")}
            term="total_mcap"
            emphasis
            change={metric("mcap_change_24h")?.value}
          />
          <MetricTile metric={metric("total_volume")} term="volume" emphasis />
          <MetricTile
            metric={metric("btc_dominance")}
            term="dominance"
            emphasis
            hint={`ETH ${metric("eth_dominance")?.value?.toFixed(1) ?? "—"}%`}
          />
          {d.fearGreed ? (
            <div className="rounded-2xl border border-border bg-surface-2/60 p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted">
                Fear &amp; Greed <InfoTip term="fear_greed" />
              </div>
              <div className="num mt-1.5 text-2xl font-semibold">
                {d.fearGreed.value}
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[11px] capitalize text-subtle">
                  {(d.fearGreed.sentiment ?? "").replace(/_/g, " ")}
                </span>
                <SourceInspector
                  sources={[d.fearGreed.source]}
                  methodology="Reported by CoinGecko in /global."
                />
              </div>
            </div>
          ) : (
            <MetricTile
              metric={metric("volume_to_mcap")}
              term="turnover"
              emphasis
            />
          )}
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {ov.loading
          ? [0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-36 rounded-2xl" />
            ))
          : d?.majors.map((c) => (
              <Link
                key={c.id}
                href={`/research?coin=${c.id}`}
                className="group rounded-2xl border border-border bg-surface/80 p-5 transition-colors hover:border-border-strong"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    {c.image ? (
                      <img
                        src={c.image}
                        alt=""
                        className="size-7 rounded-full"
                      />
                    ) : null}
                    <div>
                      <div className="text-sm font-semibold">{c.name}</div>
                      <div className="text-[11px] text-subtle">{c.symbol}</div>
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-highlight" />
                </div>
                <div className="num mt-3 text-2xl font-semibold tracking-tight">
                  ${fmtPrice(c.price)}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-subtle">
                  <div>
                    1h <Change value={c.change1h} className="block text-xs" />
                  </div>
                  <div>
                    24h <Change value={c.change24h} className="block text-xs" />
                  </div>
                  <div>
                    7d <Change value={c.change7d} className="block text-xs" />
                  </div>
                </div>
                <div className="mt-3 flex justify-between text-[11px] text-subtle">
                  <span>MCap {fmtUsd(c.marketCap)}</span>
                  <span>Vol {fmtUsd(c.volume24h)}</span>
                </div>
              </Link>
            ))}
      </div>

      <AnalystCard />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section>
          <SectionTitle
            right={
              <Link
                href="/feed"
                className="flex items-center gap-1 text-xs text-highlight hover:underline"
              >
                Full intelligence feed <ArrowRight className="size-3.5" />
              </Link>
            }
          >
            Latest intelligence
          </SectionTitle>
          <ErrorState error={feed.error} onRetry={() => void feed.refresh()} />
          {feed.loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-28 rounded-2xl" />
              ))}
            </div>
          ) : feed.data && feed.data.observations.length === 0 ? (
            <EmptyState
              title="No notable conditions detected right now"
              description="TIDAL's detection rules found nothing above their thresholds. That is itself information: markets look orderly on the measures we track."
            />
          ) : (
            <div className="space-y-3">
              {feed.data?.observations.slice(0, 5).map((o) => (
                <ObservationCard key={o.id} o={o} />
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Flame className="size-4 text-warn" /> Trending on CoinGecko
              </CardTitle>
              {d ? (
                <SourceInspector
                  sources={[d.trendingSource]}
                  methodology="CoinGecko's trending list, based on user search activity over the last 24 hours. Search popularity is not a buy signal."
                />
              ) : null}
            </CardHeader>
            <CardContent>
              {ov.loading ? (
                <Skeleton className="h-48" />
              ) : (
                <ul className="space-y-1">
                  {d?.trending.slice(0, 7).map((t) => (
                    <li key={t.id}>
                      <Link
                        href={`/research?coin=${t.id}`}
                        className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2"
                      >
                        {t.thumb ? (
                          <img
                            src={t.thumb}
                            alt=""
                            className="size-5 rounded-full"
                          />
                        ) : null}
                        <span className="flex-1 truncate">{t.name}</span>
                        <span className="text-xs text-subtle">
                          {t.rank ? `#${t.rank}` : ""}
                        </span>
                        <Change
                          value={t.change24h}
                          className="w-16 text-right text-xs"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                Sector moves (24h) <InfoTip term="relative_performance" />
              </CardTitle>
              {d ? (
                <SourceInspector
                  sources={[d.categoriesSource]}
                  methodology="Market-cap change of CoinGecko categories with at least $500M market cap, sorted by 24h change."
                />
              ) : null}
            </CardHeader>
            <CardContent>
              {ov.loading ? (
                <Skeleton className="h-48" />
              ) : d ? (
                <>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-subtle">
                    Leading
                  </div>
                  <ChangeBars
                    rows={d.leadingCategories.slice(0, 5).map((c) => ({
                      label: c.name,
                      value: c.change24h,
                      href: `/research?category=${c.id}`,
                    }))}
                  />
                  <div className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-wide text-subtle">
                    Lagging
                  </div>
                  <ChangeBars
                    rows={d.laggingCategories.slice(0, 5).map((c) => ({
                      label: c.name,
                      value: c.change24h,
                      href: `/research?category=${c.id}`,
                    }))}
                  />
                </>
              ) : null}
            </CardContent>
          </Card>

          <RecentInvestigations />
        </aside>
      </div>
      <Attribution className="mt-8" />
    </div>
  );
}
