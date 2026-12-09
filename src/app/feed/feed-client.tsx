"use client";
import { Activity, CheckCircle2, CircleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { ObservationCard } from "@/components/tidal/observation-card";
import {
  Attribution,
  EmptyState,
  ErrorState,
  Freshness,
  PageHeader,
} from "@/components/tidal/primitives";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { Observation } from "@/lib/provenance";
import { useApi } from "@/lib/use-api";

interface Feed {
  observations: Observation[];
  modules: {
    id: string;
    label: string;
    ok: boolean;
    count: number;
    error?: string;
  }[];
  generatedAt: string;
}

const SEV_RANK = { high: 3, medium: 2, low: 1, info: 0 } as const;

export function FeedClient() {
  const { data, error, loading, refresh, refreshing } = useApi<Feed>(
    "/api/feed",
    { refreshMs: 300_000 },
  );
  const [cat, setCat] = useState("all");
  const [sev, setSev] = useState("all");
  const [conf, setConf] = useState("all");
  const [q, setQ] = useState("");

  const list = useMemo(() => {
    const rows = (data?.observations ?? []).filter(
      (o) =>
        (cat === "all" || o.category === cat) &&
        (sev === "all" ||
          SEV_RANK[o.severity] >= SEV_RANK[sev as keyof typeof SEV_RANK]) &&
        (conf === "all" ||
          (conf === "high"
            ? o.confidence.level === "high"
            : o.confidence.level !== "low")) &&
        (!q || `${o.title} ${o.asset}`.toLowerCase().includes(q.toLowerCase())),
    );
    return rows;
  }, [data, cat, sev, conf, q]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Activity className="size-5" />}
        eyebrow="Overview"
        title="Intelligence Feed"
        description="Conditions detected by TIDAL's deterministic rules across derivatives, sectors, unusual activity, Solana pools and exchange liquidity. Each observation shows its evidence, detection logic and data sources."
        actions={
          <Freshness
            at={data?.generatedAt}
            onRefresh={() => void refresh()}
            refreshing={refreshing}
            label="Generated"
          />
        }
      />

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-border bg-surface/60 p-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by asset or title…"
          className="sm:max-w-xs"
          aria-label="Filter observations"
        />
        <Select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          className="sm:w-44"
          aria-label="Category"
        >
          <option value="all">All categories</option>
          <option value="derivatives">Derivatives</option>
          <option value="sector">Sector</option>
          <option value="market">Market activity</option>
          <option value="onchain">Onchain</option>
          <option value="liquidity">Liquidity</option>
        </Select>
        <Select
          value={sev}
          onChange={(e) => setSev(e.target.value)}
          className="sm:w-40"
          aria-label="Minimum severity"
        >
          <option value="all">Any severity</option>
          <option value="medium">Medium and above</option>
          <option value="high">High only</option>
        </Select>
        <Select
          value={conf}
          onChange={(e) => setConf(e.target.value)}
          className="sm:w-44"
          aria-label="Minimum confidence"
        >
          <option value="all">Any confidence</option>
          <option value="medium">Medium and above</option>
          <option value="high">High only</option>
        </Select>
        <span className="text-xs text-muted sm:ml-auto">
          {data
            ? `${list.length} of ${data.observations.length} observations`
            : ""}
        </span>
      </div>

      {data ? (
        <div
          className="mb-4 flex flex-wrap gap-2"
          aria-label="Detection modules"
        >
          {data.modules.map((m) => (
            <Badge key={m.id} tone={m.ok ? "neutral" : "warn"} title={m.error}>
              {m.ok ? (
                <CheckCircle2 className="size-3 text-pos" />
              ) : (
                <CircleAlert className="size-3" />
              )}
              {m.label}: {m.ok ? m.count : "unavailable"}
            </Badge>
          ))}
        </div>
      ) : null}

      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : data && list.length === 0 ? (
        <EmptyState
          title={
            data.observations.length
              ? "No observations match these filters"
              : "No notable conditions detected"
          }
          description={
            data.observations.length
              ? "Try widening the filters."
              : "All detection rules are below their thresholds right now. TIDAL never fills the feed with placeholder items."
          }
        />
      ) : (
        <div className="space-y-3">
          {list.map((o) => (
            <ObservationCard key={o.id} o={o} />
          ))}
        </div>
      )}
      <p className="mt-6 text-xs leading-relaxed text-subtle">
        Severity reflects how far a condition exceeds its rule threshold.
        Confidence reflects the quality of the evidence (completeness, number of
        venues, agreement, freshness and data-quality checks) — it is not a
        forecast. Thresholds are configurable via{" "}
        <code className="font-mono">TIDAL_RULES_JSON</code>.
      </p>
      <Attribution className="mt-4" />
    </div>
  );
}
