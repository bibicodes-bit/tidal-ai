"use client";
import {
  AlertTriangle,
  CircleHelp,
  Database,
  ExternalLink,
  Inbox,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useEffect, useState } from "react";
import { glossary } from "@/lib/learn/glossary";
import { describeSource, type Metric, type Source } from "@/lib/provenance";
import {
  DASH,
  fmtDateTime,
  formatMetric,
  isChangeMetric,
  timeAgo,
  toneOf,
} from "@/lib/format";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Skeleton } from "../ui/skeleton";
import { Tooltip } from "../ui/tooltip";
import type { ApiError } from "@/lib/use-api";
import { usePrefs } from "../layout/prefs-context";

/** Contextual beginner explanation for a term. */
export function InfoTip({
  term,
  className,
}: {
  term: string;
  className?: string;
}) {
  const g = glossary(term);
  const { prefs } = usePrefs();
  if (!g || !prefs.showExplanations) return null;
  return (
    <Tooltip
      content={
        <span>
          <span className="block font-semibold text-fg">{g.term}</span>
          <span className="mt-1 block text-muted">{g.short}</span>
          {g.guide ? (
            <span className="mt-1.5 block text-highlight">
              Learn more in the Learning Centre →
            </span>
          ) : null}
        </span>
      }
    >
      <button
        type="button"
        aria-label={`What is ${g.term}?`}
        className={cn(
          "inline-flex text-subtle transition-colors hover:text-highlight",
          className,
        )}
      >
        <CircleHelp className="size-3.5" />
      </button>
    </Tooltip>
  );
}

export function Change({
  value,
  className,
  decimals = 2,
}: {
  value: number | null | undefined;
  className?: string;
  decimals?: number;
}) {
  const tone = toneOf(value);
  return (
    <span
      className={cn(
        "num font-medium",
        tone === "pos" && "text-pos",
        tone === "neg" && "text-neg",
        tone === "neutral" && "text-muted",
        className,
      )}
    >
      {value === null || value === undefined || !Number.isFinite(value)
        ? DASH
        : `${value > 0 ? "+" : ""}${value.toFixed(decimals)}%`}
    </span>
  );
}

/** Live-updating "updated Xs ago" with staleness colouring and refresh. */
export function Freshness({
  at,
  onRefresh,
  refreshing,
  staleAfterSec = 300,
  label = "Updated",
}: {
  at?: string | null;
  onRefresh?: () => void;
  refreshing?: boolean;
  staleAfterSec?: number;
  label?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(id);
  }, []);
  const age = at
    ? (Math.max(now, Date.parse(at)) - Date.parse(at)) / 1000
    : null;
  const stale = age !== null && age > staleAfterSec;
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <span
        className={cn(
          "size-1.5 rounded-full",
          at ? (stale ? "bg-warn" : "bg-pos") : "bg-subtle",
        )}
        aria-hidden
      />
      <span title={at ? fmtDateTime(at) : undefined}>
        {at ? `${label} ${timeAgo(at)}` : "Not loaded"}
      </span>
      {onRefresh ? (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="rounded-md p-1 text-subtle hover:bg-surface-2 hover:text-fg disabled:opacity-50"
          aria-label="Refresh data"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
        </button>
      ) : null}
    </div>
  );
}

/** Popover showing exactly where a metric came from and how it was calculated. */
export function SourceInspector({
  metric,
  sources,
  methodology,
  children,
}: {
  metric?: Metric;
  sources?: Source[];
  methodology?: string;
  children?: React.ReactNode;
}) {
  const srcs = metric?.sources ?? sources ?? [];
  const method = metric?.methodology ?? methodology;
  return (
    <Popover>
      <PopoverTrigger asChild>
        {children ?? (
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-md px-1 text-[11px] text-subtle hover:bg-surface-2 hover:text-highlight"
            aria-label="Inspect data source"
          >
            <Database className="size-3" />
            Source
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-[22rem]">
        {metric ? (
          <div className="mb-3">
            <div className="text-xs text-muted">{metric.label}</div>
            <div className="num text-lg font-semibold">
              {formatMetric(metric.value, metric.unit, metric.key)}
            </div>
            {metric.unavailableReason ? (
              <div className="mt-1 text-xs text-warn">
                {metric.unavailableReason}
              </div>
            ) : null}
          </div>
        ) : null}
        {method ? (
          <div className="mb-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
              Methodology
            </div>
            <p className="mt-1 text-xs leading-relaxed text-fg">{method}</p>
          </div>
        ) : null}
        <div className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
          Data sources
        </div>
        <ul className="mt-1 space-y-2">
          {srcs.length === 0 ? (
            <li className="text-xs text-muted">No source recorded.</li>
          ) : null}
          {srcs.map((s, i) => (
            <li
              key={i}
              className="rounded-lg border border-border bg-surface p-2 text-xs"
            >
              <div className="font-mono text-[11px] text-highlight break-all">
                {s.endpoint}
              </div>
              <div className="mt-1 space-y-0.5 text-muted">
                {s.assetId ? <div>Asset: {s.assetId}</div> : null}
                {s.network ? <div>Network: {s.network}</div> : null}
                {s.address ? (
                  <div className="break-all">Address: {s.address}</div>
                ) : null}
                {s.period ? <div>Period: {s.period}</div> : null}
                {s.params && Object.keys(s.params).length ? (
                  <div className="break-all">
                    Params:{" "}
                    {Object.entries(s.params)
                      .map(([k, v]) => `${k}=${v}`)
                      .join("&")}
                  </div>
                ) : null}
                <div>Retrieved: {fmtDateTime(s.retrievedAt)}</div>
              </div>
            </li>
          ))}
        </ul>
        {metric?.raw !== undefined && typeof metric.raw !== "object" ? (
          <div className="mt-2 text-[11px] text-subtle">
            Original value:{" "}
            <span className="font-mono">{String(metric.raw)}</span>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** A single metric tile with tooltip + source inspector. */
export function MetricTile({
  metric,
  term,
  hint,
  emphasis,
  change,
}: {
  metric: Metric | undefined;
  term?: string;
  hint?: string;
  emphasis?: boolean;
  change?: number | null;
}) {
  if (!metric) return null;
  const tone =
    (metric.unit === "pct" || metric.unit === "rate_pct") &&
    isChangeMetric(metric.key)
      ? toneOf(metric.value)
      : "neutral";
  return (
    <div className="rounded-2xl border border-border bg-surface-2/60 p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <span>{metric.label}</span>
        {term ? <InfoTip term={term} /> : null}
      </div>
      <div
        className={cn(
          "num mt-1.5 font-semibold tracking-tight",
          emphasis ? "text-2xl" : "text-lg",
          tone === "pos" && "text-pos",
          tone === "neg" && "text-neg",
        )}
      >
        {formatMetric(metric.value, metric.unit, metric.key)}
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[11px] text-subtle">
          {change !== undefined ? (
            <Change value={change} />
          ) : (
            (hint ?? (metric.value === null ? metric.unavailableReason : null))
          )}
        </span>
        <SourceInspector metric={metric} />
      </div>
    </div>
  );
}

/** Compact metric rows with source inspection. */
export function MetricList({
  metrics,
  terms = {},
}: {
  metrics: Metric[];
  terms?: Record<string, string>;
}) {
  return (
    <dl className="divide-y divide-border">
      {metrics.map((m) => (
        <div
          key={m.key}
          className="flex items-center justify-between gap-3 py-2.5"
        >
          <dt className="flex items-center gap-1.5 text-sm text-muted">
            {m.label}
            {terms[m.key] ? <InfoTip term={terms[m.key]} /> : null}
          </dt>
          <dd className="flex items-center gap-2">
            <span
              className={cn(
                "num text-sm font-medium",
                m.value === null && "text-subtle",
              )}
              title={m.unavailableReason}
            >
              {m.value === null
                ? "Unavailable"
                : formatMetric(m.value, m.unit, m.key)}
            </span>
            <SourceInspector metric={m} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-12 text-center">
      <Inbox className="size-8 text-subtle" />
      <div className="mt-3 text-sm font-medium">{title}</div>
      {description ? (
        <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: ApiError | null;
  onRetry?: () => void;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-2xl border border-neg/25 bg-neg-soft p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-neg" />
        <div>
          <div className="text-sm font-medium text-fg">
            {error.code === "RATE_LIMITED"
              ? "Rate limit reached"
              : "Data unavailable"}
          </div>
          <p className="text-sm text-muted">{error.message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw /> Retry
        </Button>
      ) : null}
    </div>
  );
}

export function LoadingGrid({
  rows = 3,
  cols = 3,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div
      className="grid gap-4"
      style={{
        gridTemplateColumns: `repeat(auto-fit, minmax(${cols > 3 ? 180 : 240}px, 1fr))`,
      }}
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: rows * cols }).map((_, i) => (
        <Skeleton key={i} className="h-28 rounded-2xl" />
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  icon,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-3">
        {icon ? (
          <div className="mt-0.5 rounded-xl border border-border bg-surface-2 p-2.5 text-highlight">
            {icon}
          </div>
        ) : null}
        <div>
          {eyebrow ? (
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
              {eyebrow}
            </div>
          ) : null}
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function Attribution({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "flex items-center gap-1.5 text-[11px] text-subtle",
        className,
      )}
    >
      Market data provided by
      <a
        href="https://www.coingecko.com/en/api"
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-0.5 text-muted underline-offset-2 hover:text-fg hover:underline"
      >
        CoinGecko <ExternalLink className="size-3" />
      </a>
      · Analysis by TIDAL. Not financial advice.
    </p>
  );
}

export function SectionTitle({
  children,
  term,
  right,
}: {
  children: React.ReactNode;
  term?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold tracking-tight">
        {children}
        {term ? <InfoTip term={term} /> : null}
      </h2>
      {right}
    </div>
  );
}

export function describeSources(sources: Source[]) {
  return sources.map(describeSource);
}

export function GuideLink({
  slug,
  children,
}: {
  slug: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={`/learn/${slug}`}
      className="text-highlight underline-offset-2 hover:underline"
    >
      {children}
    </Link>
  );
}
