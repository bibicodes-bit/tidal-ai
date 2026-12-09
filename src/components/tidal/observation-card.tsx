"use client";
import { ChevronDown, Eye, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Observation } from "@/lib/provenance";
import { fmtDateTime, formatMetric, timeAgo } from "@/lib/format";
import { Badge } from "../ui/badge";
import { cn } from "../ui/cn";
import { InfoTip, SourceInspector } from "./primitives";

const SEV_TONE = {
  high: "neg",
  medium: "warn",
  low: "info",
  info: "neutral",
} as const;
const CAT_LABEL: Record<Observation["category"], string> = {
  derivatives: "Derivatives",
  onchain: "Onchain",
  liquidity: "Liquidity",
  market: "Market activity",
  sector: "Sector",
};

export function assetHref(o: Observation): string | null {
  const r = o.assetRef;
  if (!r) return null;
  if (r.kind === "coin")
    return o.category === "derivatives"
      ? `/perps/${r.id}`
      : `/research?coin=${r.id}`;
  if (r.kind === "token")
    return `/memecoins/token/${r.network ?? "solana"}/${r.id}`;
  if (r.kind === "pool")
    return `/liquidity?network=${r.network ?? "solana"}&pools=${r.id}`;
  if (r.kind === "category") return `/research?category=${r.id}`;
  return null;
}

export function SeverityBadge({
  severity,
}: {
  severity: Observation["severity"];
}) {
  return (
    <Badge tone={SEV_TONE[severity]} className="uppercase tracking-wide">
      {severity}
    </Badge>
  );
}

export function ConfidenceBadge({ c }: { c: Observation["confidence"] }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted">
      <ShieldCheck
        className={cn(
          "size-3.5",
          c.level === "high"
            ? "text-pos"
            : c.level === "medium"
              ? "text-warn"
              : "text-subtle",
        )}
      />
      {c.level} confidence
      <InfoTip term="confidence" />
    </span>
  );
}

export function ObservationCard({
  o,
  defaultOpen = false,
}: {
  o: Observation;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const href = assetHref(o);
  return (
    <article className="animate-fade-up rounded-2xl border border-border bg-surface/80 transition-colors hover:border-border-strong">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-3 p-4 text-left"
        aria-expanded={open}
      >
        <div
          className={cn(
            "mt-1 h-10 w-1 shrink-0 rounded-full",
            o.severity === "high"
              ? "bg-neg"
              : o.severity === "medium"
                ? "bg-warn"
                : "bg-highlight/60",
          )}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={o.severity} />
            <Badge tone="accent">{CAT_LABEL[o.category]}</Badge>
            <span
              className="text-[11px] text-subtle"
              title={fmtDateTime(o.detectedAt)}
            >
              Detected {timeAgo(o.detectedAt)}
            </span>
          </div>
          <h3 className="mt-1.5 text-sm font-semibold leading-snug text-fg">
            {o.title}
          </h3>
          <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted">
            {o.explanation}
          </p>
          <div className="mt-2 text-xs text-muted">{o.asset}</div>
        </div>
        <ChevronDown
          className={cn(
            "mt-1 size-4 shrink-0 text-subtle transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      <div className="-mt-2 px-4 pb-3 pl-8">
        <ConfidenceBadge c={o.confidence} />
      </div>
      {open ? (
        <div className="border-t border-border px-4 pb-4 pt-3 sm:pl-8">
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
                Explanation
              </h4>
              <p className="mt-1 text-sm leading-relaxed text-fg">
                {o.explanation}
              </p>
              <h4 className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-subtle">
                What to monitor next
              </h4>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-muted">
                {o.monitorNext.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              <h4 className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-subtle">
                Detection logic
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {o.detectionLogic}
              </p>
            </div>
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
                Supporting metrics
              </h4>
              <dl className="mt-1 divide-y divide-border rounded-xl border border-border bg-surface-2/50 px-3">
                {o.metrics.map((m) => (
                  <div
                    key={m.key}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <dt className="text-xs text-muted">{m.label}</dt>
                    <dd className="flex items-center gap-1.5">
                      <span className="num text-sm font-medium">
                        {m.value === null
                          ? "Unavailable"
                          : formatMetric(m.value, m.unit, m.key)}
                      </span>
                      <SourceInspector metric={m} />
                    </dd>
                  </div>
                ))}
              </dl>
              <h4 className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-subtle">
                Confidence ({Math.round(o.confidence.score * 100)}/100) —
                evidence quality
              </h4>
              <ul className="mt-1 space-y-0.5 text-xs text-muted">
                {o.confidence.reasons.map((r) => (
                  <li key={r}>· {r}</li>
                ))}
              </ul>
              <div className="mt-3 text-[11px] text-subtle">
                Data: {o.dataSources.join(" · ")}
              </div>
            </div>
          </div>
          {href ? (
            <Link
              href={href}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-highlight hover:underline"
            >
              <Eye className="size-4" /> Investigate {o.asset}
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
