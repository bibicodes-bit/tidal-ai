"use client";
import {
  AlertTriangle,
  BrainCircuit,
  Clock,
  Database,
  Eye,
  FileText,
  Loader2,
  Play,
  Radar,
  Search,
  Sparkles,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  Attribution,
  EmptyState,
  ErrorState,
  LoadingGrid,
  PageHeader,
  SourceInspector,
} from "@/components/tidal/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import type { Briefing } from "@/lib/agent/analyst";
import type { AgentStep } from "@/lib/agent/types";
import { describeSource } from "@/lib/provenance";
import { fmtDateTime, formatMetric, timeAgo, timeUntil } from "@/lib/format";
import { apiFetch, useApi, type ApiError } from "@/lib/use-api";

interface AnalystState {
  latest: Briefing | null;
  history: {
    id: string;
    createdAt: string;
    headline: string;
    mode: "llm" | "deterministic";
    trigger: "schedule" | "manual";
    findings: number | null;
  }[];
  schedule: { intervalMinutes: number | null; nextRunAt: string | null };
  live: { startedAt: string; trigger: string; steps: AgentStep[] } | null;
  aiEnabled: boolean;
  canRun: boolean;
}

const SEVERITY_TONE = { high: "neg", medium: "warn", low: "info" } as const;

function every(minutes: number) {
  return minutes % 60 === 0
    ? `every ${minutes / 60} hour${minutes === 60 ? "" : "s"}`
    : `every ${minutes} minutes`;
}

function StepIcon({ kind }: { kind: AgentStep["kind"] }) {
  const Icon =
    kind === "context"
      ? Eye
      : kind === "reasoning"
        ? BrainCircuit
        : kind === "tool"
          ? Wrench
          : FileText;
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-highlight">
      <Icon className="size-3.5" />
    </span>
  );
}

/** The agent's step-by-step record: what it looked at, decided and called. */
function Trace({
  steps,
  live = false,
}: {
  steps: AgentStep[];
  live?: boolean;
}) {
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3">
          <StepIcon kind={s.kind} />
          <div className="min-w-0 flex-1 pt-0.5 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">
                {s.kind === "context"
                  ? "Reviewed detections"
                  : s.kind === "reasoning"
                    ? "Reasoning"
                    : s.kind === "tool"
                      ? `Called ${s.tool}`
                      : "Wrote briefing"}
              </span>
              <span className="num shrink-0 text-[11px] text-subtle">
                {(s.at / 1000).toFixed(1)}s
              </span>
            </div>
            {s.text ? (
              <p className="mt-0.5 whitespace-pre-line text-muted">{s.text}</p>
            ) : null}
            {s.kind === "tool" ? (
              <p className="mt-0.5 truncate font-mono text-[11px] text-subtle">
                {JSON.stringify(s.input)}
                {s.ok === false ? (
                  <span className="ml-2 text-neg">{s.error}</span>
                ) : null}
              </p>
            ) : null}
          </div>
        </li>
      ))}
      {live ? (
        <li className="flex items-center gap-3 text-sm text-muted">
          <span className="grid size-7 place-items-center">
            <Loader2 className="size-4 animate-spin text-highlight" />
          </span>
          Working…
        </li>
      ) : null}
    </ol>
  );
}

function assetHref(a: string) {
  return /^[a-z0-9-]{2,}$/.test(a) ? `/research?coin=${a}` : null;
}

function BriefingView({ b }: { b: Briefing }) {
  const metrics = new Map(b.metrics.map((m) => [m.key, m]));
  const tokens = b.usage
    ? Math.round((b.usage.inputTokens + b.usage.outputTokens) / 1000)
    : null;
  return (
    <article className="space-y-6">
      <header className="rounded-2xl border border-border bg-surface/80 p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
          <Badge tone={b.mode === "llm" ? "accent" : "neutral"}>
            {b.mode === "llm" ? (
              <>
                <Sparkles className="size-3" /> AI briefing
              </>
            ) : (
              "Automated digest"
            )}
          </Badge>
          <span title={fmtDateTime(b.createdAt)}>{timeAgo(b.createdAt)}</span>
          <span>·</span>
          <span>
            {b.trigger === "manual" ? "Run manually" : "Scheduled run"}
          </span>
          <span>·</span>
          <span>{(b.durationMs / 1000).toFixed(0)}s</span>
          <span>·</span>
          <span>
            {b.toolCalls.length} data call{b.toolCalls.length === 1 ? "" : "s"}
          </span>
          {tokens !== null ? (
            <>
              <span>·</span>
              <span title="Model tokens used, including cached input">
                {tokens}k tokens
              </span>
            </>
          ) : null}
        </div>
        <h2 className="mt-3 text-xl font-semibold leading-snug">
          {b.headline}
        </h2>
        {b.summary ? <p className="mt-2 text-muted">{b.summary}</p> : null}
        {b.marketContext ? (
          <p className="mt-2 text-sm text-subtle">{b.marketContext}</p>
        ) : null}
        {b.notice ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-warn/25 bg-warn-soft p-3 text-xs text-warn">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {b.notice}
          </div>
        ) : null}
        {b.unverifiedFigures.length ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-neg/25 bg-neg-soft p-3 text-xs">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-neg" />
            <span>
              These figures couldn&apos;t be matched to the data the analyst
              retrieved, so treat them with caution:{" "}
              <span className="font-mono">
                {b.unverifiedFigures.join(", ")}
              </span>
            </span>
          </div>
        ) : null}
      </header>

      {b.findings.length ? (
        <section className="grid gap-4 lg:grid-cols-2">
          {b.findings.map((f, i) => (
            <div
              key={i}
              className={cn(
                "rounded-2xl border border-border bg-surface/80 p-5",
                i === 0 && b.findings.length % 2 === 1 && "lg:col-span-2",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={SEVERITY_TONE[f.severity]}>{f.severity}</Badge>
                {f.assets.map((a) => {
                  const href = assetHref(a);
                  return href ? (
                    <Link
                      key={a}
                      href={href}
                      className="rounded-md border border-border px-1.5 py-0.5 text-[11px] text-muted hover:text-highlight"
                    >
                      {a}
                    </Link>
                  ) : (
                    <span
                      key={a}
                      className="rounded-md border border-border px-1.5 py-0.5 text-[11px] text-muted"
                    >
                      {a}
                    </span>
                  );
                })}
              </div>
              <h3 className="mt-2 font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted">{f.whatHappened}</p>
              <p className="mt-2 text-sm">
                <span className="font-medium">Why it matters: </span>
                <span className="text-muted">{f.whyItMatters}</span>
              </p>
              {f.evidence.length ? (
                <ul className="mt-3 space-y-1.5">
                  {f.evidence.map((e, j) => (
                    <li key={j} className="flex items-start gap-2 text-sm">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-highlight" />
                      <span className="flex-1">
                        {e.text}
                        {e.metricKeys
                          .map((k) => metrics.get(k))
                          .filter((m) => m !== undefined)
                          .map((m) => {
                            const shown = formatMetric(m.value, m.unit, m.key);
                            const repeats = e.text.includes(shown);
                            // A chip naming this metric with a different
                            // figure would contradict the text: never show it.
                            if (!repeats && e.text.includes(m.label))
                              return null;
                            return (
                              <SourceInspector key={m.key} metric={m}>
                                <button
                                  type="button"
                                  className="ml-1.5 inline-flex items-center gap-1 rounded-md border border-border bg-surface-2 px-1.5 py-0.5 align-middle text-[10px] text-muted hover:text-highlight"
                                >
                                  {repeats ? (
                                    <>
                                      <Database className="size-3" /> Source
                                    </>
                                  ) : (
                                    <>
                                      {m.label}: {shown}
                                    </>
                                  )}
                                </button>
                              </SourceInspector>
                            );
                          })}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {f.watchNext ? (
                <p className="mt-3 rounded-xl bg-surface-2/60 px-3 py-2 text-xs text-muted">
                  <span className="font-medium text-fg">Watch next: </span>
                  {f.watchNext}
                </p>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      {b.caveats.length ? (
        <div className="rounded-2xl bg-surface-2/50 p-4 text-xs text-muted">
          <div className="mb-1 font-semibold uppercase tracking-wide text-subtle">
            Caveats
          </div>
          <ul className="space-y-0.5">
            {b.caveats.map((c) => (
              <li key={c}>· {c}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="rounded-2xl border border-border bg-surface/80 p-5">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <BrainCircuit className="size-4 text-accent" /> How the analyst
            worked
          </h3>
          <p className="mb-4 text-xs text-subtle">
            {b.mode === "llm"
              ? "Every decision the agent made in this run, in order: what it reviewed, what it chose to investigate, which tools it called and when it wrote the briefing."
              : "This run had no AI step: the digest lists TIDAL's top detections as they are."}
          </p>
          <Trace steps={b.trace} />
        </div>
        <div className="rounded-2xl border border-border bg-surface/80 p-5 text-xs">
          <h3 className="mb-2 text-sm font-semibold">Sources</h3>
          <p className="mb-2 text-subtle">
            {b.detectionsReviewed} detections reviewed
            {b.model ? ` · model ${b.model}` : ""}
          </p>
          <ul className="space-y-1 font-mono text-[10px] text-muted">
            {b.sources.slice(0, 24).map((s, i) => (
              <li key={i}>{describeSource(s)}</li>
            ))}
          </ul>
        </div>
      </section>
    </article>
  );
}

export function AnalystClient() {
  const sp = useSearchParams();
  const router = useRouter();
  const viewing = sp.get("id");
  const [running, setRunning] = useState(false);
  const state = useApi<AnalystState>("/api/analyst", {
    refreshMs: running ? 1500 : 30_000,
  });
  const older = useApi<{ briefing: Briefing }>(
    viewing ? `/api/analyst/${viewing}` : null,
  );
  const s = state.data;
  const live = s?.live ?? null;
  const shown = viewing ? (older.data?.briefing ?? null) : (s?.latest ?? null);

  const runNow = async () => {
    setRunning(true);
    try {
      await apiFetch("/api/analyst/run", { method: "POST" });
      toast.success("The analyst finished a new briefing");
      if (viewing) router.push("/analyst");
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setRunning(false);
      void state.refresh();
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Radar className="size-5" />}
        eyebrow="AI Assistant"
        title="AI Analyst"
        description="An autonomous agent that watches the market for you. On a schedule, it reviews what TIDAL's detection rules flag, decides what deserves a closer look, investigates with live data, and writes a briefing."
        actions={
          s?.canRun ? (
            <Button
              variant="primary"
              onClick={() => void runNow()}
              disabled={running || Boolean(live)}
            >
              {running || live ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Play />
              )}
              {running || live ? "Analyst working…" : "Run now"}
            </Button>
          ) : null
        }
      />

      {s ? (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface-2/50 px-4 py-3 text-sm">
          <Badge tone={s.aiEnabled ? "accent" : "warn"}>
            {s.aiEnabled
              ? "AI analysis on"
              : "AI analysis off: automated digests"}
          </Badge>
          <span className="flex items-center gap-1.5 text-muted">
            <Clock className="size-3.5" />
            {s.schedule.intervalMinutes
              ? `Runs ${every(s.schedule.intervalMinutes)}${s.schedule.nextRunAt ? `, next run ${timeUntil(s.schedule.nextRunAt)}` : ""}`
              : "Scheduled runs are off"}
          </span>
          <span className="text-xs text-subtle">
            Checks happen while the server runs; this is periodic analysis, not
            live streaming.
          </span>
        </div>
      ) : null}

      <ErrorState error={state.error} onRetry={() => void state.refresh()} />

      {live ? (
        <div className="mb-6 rounded-2xl border border-highlight/30 bg-highlight-soft/40 p-5">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <Search className="size-4 text-highlight" /> The analyst is
            investigating now
          </h2>
          <p className="mb-4 text-xs text-muted">
            Live view of the agent&apos;s steps. This page updates as it works.
          </p>
          <Trace steps={live.steps} live />
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          {viewing ? (
            <Link
              href="/analyst"
              className="mb-3 inline-block text-sm text-highlight hover:underline"
            >
              ← Back to the latest briefing
            </Link>
          ) : null}
          {state.loading || (viewing && older.loading) ? (
            <LoadingGrid rows={2} cols={2} />
          ) : shown ? (
            <BriefingView b={shown} />
          ) : (
            <EmptyState
              title="No briefings yet"
              description={
                s?.canRun
                  ? "Run the analyst now, or wait for its next scheduled run."
                  : "The analyst's first briefing will appear here after its next scheduled run."
              }
            />
          )}
        </div>
        <aside className="rounded-2xl border border-border bg-surface/80 p-4">
          <h3 className="mb-3 text-sm font-semibold">Past briefings</h3>
          {s?.history.length ? (
            <ul className="space-y-1">
              {s.history.map((h, i) => {
                const active = viewing ? viewing === h.id : i === 0;
                return (
                  <li key={h.id}>
                    <Link
                      href={i === 0 ? "/analyst" : `/analyst?id=${h.id}`}
                      className={cn(
                        "block rounded-xl px-3 py-2 text-sm transition-colors",
                        active
                          ? "bg-surface-2 text-fg"
                          : "text-muted hover:bg-surface-2/60 hover:text-fg",
                      )}
                    >
                      <span className="line-clamp-2">{h.headline}</span>
                      <span className="mt-0.5 block text-[11px] text-subtle">
                        {timeAgo(h.createdAt)} ·{" "}
                        {h.mode === "llm" ? "AI" : "digest"}
                        {h.findings !== null
                          ? ` · ${h.findings} finding${h.findings === 1 ? "" : "s"}`
                          : ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-subtle">None yet.</p>
          )}
        </aside>
      </div>
      <Attribution className="mt-8" />
    </div>
  );
}
