"use client";
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  Cpu,
  Loader2,
  MessageSquareText,
  Wrench,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SaveReportButton } from "@/components/tidal/actions";
import { ObservationCard } from "@/components/tidal/observation-card";
import {
  Attribution,
  PageHeader,
  SourceInspector,
} from "@/components/tidal/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import type { AskMode, AskResponse } from "@/lib/agent/types";
import { usePrefs } from "@/components/layout/prefs-context";
import { ASK_MODE_COPY, AskModeSelector } from "@/components/tidal/ask-mode";
import { describeSource } from "@/lib/provenance";
import { fmtDateTime, formatMetric, timeAgo } from "@/lib/format";
import { apiFetch, useApi, type ApiError } from "@/lib/use-api";

const EXAMPLES = [
  "What's happening in the crypto market today?",
  "Is SOL open interest rising or falling, and what does funding say?",
  "Compare BTC vs ETH vs SOL over 90 days",
  "How deep is the order book for ETH?",
  "Which Solana pools show liquidity stress right now?",
  "How are memecoins performing as a sector?",
];

interface Turn {
  q: string;
  r?: AskResponse;
  error?: ApiError;
}

function Answer({ r }: { r: AskResponse }) {
  const metricMap = new Map(r.metrics.map((m) => [m.key, m]));
  return (
    <div className="space-y-4">
      {r.notice ? (
        <div className="flex items-start gap-2 rounded-xl border border-warn/25 bg-warn-soft p-3 text-xs text-warn">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          {r.notice}
        </div>
      ) : null}
      <div>
        <h3 className="text-base font-semibold leading-snug">
          {r.answer.headline}
        </h3>
        {r.answer.body
          ? r.answer.body.split(/\n{2,}/).map((p, i) => (
              <p key={i} className="mt-2 text-sm leading-relaxed text-muted">
                {p}
              </p>
            ))
          : null}
      </div>
      {r.unverifiedFigures.length ? (
        <div className="flex items-start gap-2 rounded-xl border border-neg/25 bg-neg-soft p-3 text-xs text-fg">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-neg" />
          <span>
            TIDAL could not match these figures to retrieved data, so treat them
            with caution:{" "}
            <span className="font-mono">{r.unverifiedFigures.join(", ")}</span>
          </span>
        </div>
      ) : null}
      {r.answer.keyPoints.length ? (
        <ul className="space-y-2">
          {r.answer.keyPoints.map((k, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-highlight" />
              <span className="flex-1">
                {k.text}
                {k.metricKeys
                  .map((key) => metricMap.get(key))
                  .filter((m) => m !== undefined)
                  .map((m) => (
                    <SourceInspector key={m.key} metric={m}>
                      <button
                        type="button"
                        className="ml-1.5 inline-flex items-center rounded-md border border-border bg-surface-2 px-1.5 py-0.5 align-middle text-[10px] text-muted hover:text-highlight"
                      >
                        {m.label}: {formatMetric(m.value, m.unit, m.key)}
                      </button>
                    </SourceInspector>
                  ))}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {r.answer.caveats.length ? (
        <div className="rounded-xl bg-surface-2/60 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-subtle">
            Caveats
          </div>
          <ul className="mt-1 space-y-0.5 text-xs text-muted">
            {r.answer.caveats.map((c) => (
              <li key={c}>· {c}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {r.observations.length ? (
        <details className="group">
          <summary className="cursor-pointer text-xs font-medium text-highlight">
            Related observations ({r.observations.length})
          </summary>
          <div className="mt-2 space-y-2">
            {r.observations.slice(0, 5).map((o) => (
              <ObservationCard key={o.id} o={o} />
            ))}
          </div>
        </details>
      ) : null}
      <details>
        <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted">
          <Wrench className="size-3.5" /> How this answer was built —{" "}
          {r.toolCalls.length} data retrieval
          {r.toolCalls.length === 1 ? "" : "s"}, {r.metrics.length} metrics,{" "}
          {r.sources.length} sources
        </summary>
        <div className="mt-2 space-y-3 rounded-xl border border-border bg-surface-2/40 p-3 text-xs">
          <div>
            <div className="font-semibold text-fg">Pipeline</div>
            <p className="text-muted">
              Question →{" "}
              {r.mode === "llm"
                ? `${r.model} selected tools`
                : "deterministic intent router selected tools"}{" "}
              → CoinGecko data retrieval → TIDAL deterministic calculations →{" "}
              {r.mode === "llm"
                ? "AI explanation (structured output, figures checked against tool data)"
                : "templated answer (no AI text)"}
              .
            </p>
          </div>
          <ol className="space-y-1">
            {r.toolCalls.map((t, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <Badge tone={t.ok ? "info" : "neg"}>{t.name}</Badge>
                <span className="font-mono text-[10px] text-subtle">
                  {JSON.stringify(t.input)}
                </span>
                {t.retrievedAt ? (
                  <span className="text-subtle">
                    retrieved {fmtDateTime(t.retrievedAt)}
                  </span>
                ) : null}
                {t.error ? <span className="text-neg">{t.error}</span> : null}
              </li>
            ))}
          </ol>
          <div>
            <div className="font-semibold text-fg">Sources</div>
            <ul className="mt-1 space-y-0.5 font-mono text-[10px] text-muted">
              {r.sources.slice(0, 20).map((s, i) => (
                <li key={i}>{describeSource(s)}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>
    </div>
  );
}

export function AskClient() {
  const sp = useSearchParams();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // Model name and setup hints are only present for admins.
  const status = useApi<{
    admin: boolean;
    llm: {
      configured: boolean;
      model?: string | null;
      howToEnable?: string | null;
    };
  }>("/api/status");
  const endRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const { prefs, setPrefs } = usePrefs();
  const mode = prefs.askMode;
  const setMode = (m: AskMode) => {
    setPrefs({ ...prefs, askMode: m });
    void apiFetch("/api/prefs", {
      method: "POST",
      body: JSON.stringify({ askMode: m }),
    }).catch(() => undefined);
  };

  const ask = async (q: string) => {
    const question = q.trim();
    if (question.length < 3 || busy) return;
    setBusy(true);
    setInput("");
    const history = turns
      .flatMap((t) =>
        t.r
          ? [
              { role: "user" as const, content: t.q },
              {
                role: "assistant" as const,
                content: `${t.r.answer.headline}\n${t.r.answer.body}`,
              },
            ]
          : [],
      )
      .slice(-6);
    setTurns((t) => [...t, { q: question }]);
    try {
      const r = await apiFetch<AskResponse>("/api/agent/ask", {
        method: "POST",
        body: JSON.stringify({ question, history, mode }),
      });
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, r } : x)));
    } catch (e) {
      setTurns((t) =>
        t.map((x, i) =>
          i === t.length - 1 ? { ...x, error: e as ApiError } : x,
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const q = sp.get("q");
    if (q && !started.current) {
      started.current = true;
      void ask(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const llm = status.data?.llm;
  const admin = Boolean(status.data?.admin);
  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<MessageSquareText className="size-5" />}
        eyebrow="AI Assistant"
        title="Ask TIDAL"
        description="Ask about markets, assets, tokens or liquidity. TIDAL retrieves CoinGecko data, runs deterministic calculations and then explains the result — every figure is traceable to its source."
        actions={
          llm ? (
            <Badge
              tone={llm.configured ? "accent" : "warn"}
              title={llm.howToEnable ?? undefined}
            >
              <Cpu className="size-3" />{" "}
              {llm.configured
                ? llm.model
                  ? `AI: ${llm.model}`
                  : "AI explanations on"
                : "AI explanations off — deterministic mode"}
            </Badge>
          ) : null
        }
      />
      {admin && llm && !llm.configured && mode !== "deterministic" ? (
        <div className="mb-4 rounded-2xl border border-warn/25 bg-warn-soft p-4 text-sm">
          <div className="font-medium text-warn">
            No LLM credential configured
          </div>
          <p className="mt-1 text-muted">
            Ask TIDAL still works: it routes your question to the right data
            tools and answers from the numbers alone. To enable AI-written
            explanations, add an Anthropic credential on the server — run{" "}
            <code className="font-mono text-fg">ant auth login</code> and set{" "}
            <code className="font-mono text-fg">
              TIDAL_LLM_PROVIDER=anthropic
            </code>
            , or set{" "}
            <code className="font-mono text-fg">ANTHROPIC_API_KEY</code> in{" "}
            <code className="font-mono">.env.local</code> — then restart the
            server.
          </p>
        </div>
      ) : null}

      <div className="space-y-6">
        {turns.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface/60 p-6">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Bot className="size-4 text-accent" /> Try asking
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {EXAMPLES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => void ask(e)}
                  className="rounded-xl border border-border bg-surface-2/50 px-3 py-2.5 text-left text-sm text-muted transition-colors hover:border-border-strong hover:text-fg"
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {turns.map((t, i) => (
          <div key={i} className="space-y-3">
            <div className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-md bg-highlight-soft px-4 py-2.5 text-sm text-fg">
                {t.q}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-surface/80 p-5">
              {t.r ? (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] text-subtle">
                      <Badge
                        tone={
                          t.r.companion
                            ? "info"
                            : t.r.mode === "llm"
                              ? "accent"
                              : "neutral"
                        }
                      >
                        {t.r.companion
                          ? "AI + deterministic"
                          : t.r.mode === "llm"
                            ? "AI explanation"
                            : "Deterministic answer"}
                      </Badge>
                      Generated {timeAgo(t.r.generatedAt)}
                    </div>
                    <SaveReportButton
                      type="assistant"
                      title={t.q.slice(0, 120)}
                      subject="Ask TIDAL"
                      payload={t.r}
                    />
                  </div>
                  {t.r.companion ? (
                    <div className="grid gap-5 xl:grid-cols-2">
                      <section aria-label="AI explanation" className="min-w-0">
                        <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-fg">
                          <ASK_MODE_COPY.ai.icon className="size-3.5" /> AI
                          explanation
                        </h3>
                        <Answer r={t.r} />
                      </section>
                      <section
                        aria-label="Deterministic answer"
                        className="min-w-0 border-t border-border pt-5 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0"
                      >
                        <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                          <ASK_MODE_COPY.deterministic.icon className="size-3.5" />{" "}
                          Deterministic (numbers only)
                        </h3>
                        <Answer r={t.r.companion} />
                      </section>
                    </div>
                  ) : (
                    <Answer r={t.r} />
                  )}
                  {t.r.answer.followUps.length ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {t.r.answer.followUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          disabled={busy}
                          onClick={() => void ask(f)}
                          className="rounded-full border border-border px-3 py-1 text-xs text-muted hover:border-highlight/50 hover:text-fg disabled:opacity-50"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : t.error ? (
                <div className="flex items-center gap-2 text-sm text-neg">
                  <AlertTriangle className="size-4" /> {t.error.message}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-muted">
                  <Loader2 className="size-4 animate-spin" /> Retrieving data
                  and running calculations…
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form
        className="sticky bottom-4 mt-6"
        aria-describedby="ask-mode-help"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
      >
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-subtle">Answer mode</span>
          <AskModeSelector
            value={mode}
            onChange={setMode}
            aiAvailable={Boolean(llm?.configured)}
            size="sm"
          />
          <span id="ask-mode-help" className="text-[11px] text-subtle">
            {ASK_MODE_COPY[mode].description}
          </span>
        </div>
        <div
          className={cn(
            "flex items-end gap-2 rounded-2xl border border-border-strong bg-surface-2/95 p-2 shadow-2xl shadow-black/20 backdrop-blur",
            busy && "opacity-80",
          )}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(input);
              }
            }}
            rows={1}
            maxLength={600}
            placeholder="Ask about a coin, a token address, funding, liquidity…"
            aria-label="Ask TIDAL a question"
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-sm outline-none placeholder:text-subtle"
          />
          <Button
            type="submit"
            variant="primary"
            size="icon"
            disabled={busy || input.trim().length < 3}
            aria-label="Send question"
          >
            {busy ? <Loader2 className="animate-spin" /> : <ArrowUp />}
          </Button>
        </div>
        <p className="mt-2 text-center text-[11px] text-subtle">
          Answers explain data; they are not predictions or financial advice.
        </p>
      </form>
      <Attribution className="mt-4" />
    </div>
  );
}
