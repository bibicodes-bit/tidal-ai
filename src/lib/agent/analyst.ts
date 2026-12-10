import "server-only";
import { z } from "zod";
import { CoinGeckoError } from "../coingecko/client";
import { formatMetric } from "../format";
import {
  dedupeSources,
  type Metric,
  type Observation,
  type Source,
} from "../provenance";
import { getIntelligenceFeed } from "../services/feed";
import { getStore } from "../store";
import { TIDAL_RULES } from "./anthropic";
import { getProvider } from "./provider";
import { getTool, type ToolResult } from "./tools";
import type { AgentStep, AgentUsage, ToolCallRecord } from "./types";
import { findUnverifiedFigures } from "./verify";

/**
 * TIDAL's autonomous analyst.
 *
 * Runs on a schedule with no user prompt. Each run the agent:
 *   1. reviews what TIDAL's detection rules currently flag,
 *   2. decides which 1–3 situations most deserve a closer look,
 *   3. investigates each with the same data tools as Ask TIDAL (multi-step),
 *   4. writes a briefing; every figure is checked against retrieved data.
 *
 * Without an LLM (or if the call fails) it writes a clearly labelled
 * automated digest of the top detections instead, so the page stays useful.
 */

export const ANALYST_OWNER = "system:analyst";
const MAX_TOOL_CALLS = 10;
const MAX_FINDINGS = 3;

export interface BriefingFinding {
  title: string;
  assets: string[];
  severity: "low" | "medium" | "high";
  whatHappened: string;
  whyItMatters: string;
  evidence: { text: string; metricKeys: string[] }[];
  watchNext: string;
}

export interface Briefing {
  id: string;
  createdAt: string;
  trigger: "schedule" | "manual";
  mode: "llm" | "deterministic";
  model: string | null;
  headline: string;
  summary: string;
  marketContext: string;
  findings: BriefingFinding[];
  caveats: string[];
  trace: AgentStep[];
  toolCalls: ToolCallRecord[];
  metrics: Metric[];
  sources: Source[];
  unverifiedFigures: string[];
  usage: AgentUsage | null;
  durationMs: number;
  detectionsReviewed: number;
  notice?: string;
}

const BRIEFING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "summary", "marketContext", "findings", "caveats"],
  properties: {
    headline: {
      type: "string",
      description: "One sentence: the most important thing right now.",
    },
    summary: {
      type: "string",
      description: "2–3 sentences tying the findings together.",
    },
    marketContext: {
      type: "string",
      description:
        "1–2 sentences on the overall market backdrop, from tool data.",
    },
    findings: {
      type: "array",
      description: "1 to 3 investigated situations, most important first.",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "title",
          "assets",
          "severity",
          "whatHappened",
          "whyItMatters",
          "evidence",
          "watchNext",
        ],
        properties: {
          title: { type: "string" },
          assets: {
            type: "array",
            items: { type: "string" },
            description: "CoinGecko ids or symbols involved.",
          },
          severity: { type: "string", enum: ["low", "medium", "high"] },
          whatHappened: { type: "string" },
          whyItMatters: { type: "string" },
          evidence: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "metricKeys"],
              properties: {
                text: { type: "string" },
                metricKeys: { type: "array", items: { type: "string" } },
              },
            },
          },
          watchNext: {
            type: "string",
            description: "What would confirm or contradict this.",
          },
        },
      },
    },
    caveats: { type: "array", items: { type: "string" } },
  },
} as const;

const BriefingZ = z.object({
  headline: z.string().min(1),
  summary: z.string(),
  marketContext: z.string(),
  findings: z.array(
    z.object({
      title: z.string(),
      assets: z.array(z.string()),
      severity: z.enum(["low", "medium", "high"]),
      whatHappened: z.string(),
      whyItMatters: z.string(),
      evidence: z.array(
        z.object({ text: z.string(), metricKeys: z.array(z.string()) }),
      ),
      watchNext: z.string(),
    }),
  ),
  caveats: z.array(z.string()),
});

const ANALYST_SYSTEM = `${TIDAL_RULES}

You are TIDAL's autonomous market analyst. You run on a schedule; no user is present, so do not ask questions. Each run:
1. Review the current detections listed in the message and decide which 1–3 situations most deserve a closer look. Prefer high-severity, well-evidenced, market-relevant situations; avoid picking near-duplicates.
2. Investigate each with tools: confirm the data, add context (derivatives detail, price history, liquidity, sector, token risk) and look for evidence that would confirm or contradict the detection.
3. Write a briefing for TIDAL users: plain language, evidence-first, no hype.
Budget: at most ${MAX_TOOL_CALLS} tool calls in total. Stop investigating once you have enough evidence.
Every number in the briefing must come from tool results in this run or from the detections list. In evidence.metricKeys, use metric "key" values from tool results. Do not predict prices or give financial advice.`;

const SEVERITY_RANK: Record<string, number> = {
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

/** Highest priority first: severity, then evidence quality. */
export function rankObservations(obs: Observation[]): Observation[] {
  return [...obs].sort(
    (a, b) =>
      (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0) ||
      b.confidence.score - a.confidence.score,
  );
}

function digest(obs: Observation[]): string {
  return obs
    .map(
      (o) =>
        `- [${o.severity}] ${o.category} · ${o.asset}${o.assetRef ? ` (${o.assetRef.kind}:${o.assetRef.id}${o.assetRef.network ? `@${o.assetRef.network}` : ""})` : ""}: ${o.title} (evidence quality ${o.confidence.level})`,
    )
    .join("\n");
}

// ── Run state (one run at a time per server; the live trace is readable) ──
interface LiveRun {
  startedAt: number;
  trigger: Briefing["trigger"];
  steps: AgentStep[];
}
const g = globalThis as unknown as { __tidalAnalystRun?: LiveRun | null };

export function currentRun(): LiveRun | null {
  return g.__tidalAnalystRun ?? null;
}

export function analystIntervalMinutes(): number {
  const raw = process.env.TIDAL_ANALYST_INTERVAL_MINUTES;
  const n = raw === undefined ? 360 : Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.max(30, n) : 0;
}

/** Lightweight listing entry (report lists don't include payloads). */
export interface BriefingSummary {
  id: string;
  createdAt: string;
  headline: string;
  mode: Briefing["mode"];
  trigger: Briefing["trigger"];
  findings: number | null;
}

/** Encoded in the report's subject so listings need no payloads. */
function subjectFor(b: Omit<Briefing, "id" | "createdAt">) {
  return `analyst:${b.mode}:${b.trigger}:${b.findings.length}`;
}

function parseSubject(subject: string) {
  const m = /^analyst:(llm|deterministic):(schedule|manual):(d+)$/.exec(
    subject,
  );
  return m
    ? {
        mode: m[1] as Briefing["mode"],
        trigger: m[2] as Briefing["trigger"],
        findings: Number(m[3]),
      }
    : {
        mode: (/AI briefing/.test(subject)
          ? "llm"
          : "deterministic") as Briefing["mode"],
        trigger: "schedule" as const,
        findings: null,
      };
}

export async function listBriefings(limit = 20): Promise<BriefingSummary[]> {
  const rows = await getStore().listReports(ANALYST_OWNER);
  return rows
    .filter((r) => r.type === "briefing")
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      headline: r.title,
      ...parseSubject(r.subject),
    }));
}

export async function getBriefing(id: string): Promise<Briefing | null> {
  const r = await getStore().getReport(ANALYST_OWNER, id);
  return r && r.type === "briefing" && r.payload
    ? { ...(r.payload as Briefing), id: r.id, createdAt: r.createdAt }
    : null;
}

export async function latestBriefing(): Promise<Briefing | null> {
  const [first] = await listBriefings(1);
  return first ? getBriefing(first.id) : null;
}

/** Is a scheduled run due? */
export async function analystDue(now = Date.now()): Promise<boolean> {
  const every = analystIntervalMinutes();
  if (!every) return false;
  const [last] = await listBriefings(1);
  return !last || now - Date.parse(last.createdAt) >= every * 60_000;
}

export class AnalystBusyError extends Error {
  constructor() {
    super("The analyst is already running.");
  }
}

export async function runAnalyst(opts: {
  trigger: Briefing["trigger"];
}): Promise<Briefing> {
  if (g.__tidalAnalystRun) throw new AnalystBusyError();
  const live: LiveRun = {
    startedAt: Date.now(),
    trigger: opts.trigger,
    steps: [],
  };
  g.__tidalAnalystRun = live;
  const step = (s: Omit<AgentStep, "at">) =>
    live.steps.push({ ...s, at: Date.now() - live.startedAt });
  try {
    const feed = await getIntelligenceFeed();
    const ranked = rankObservations(feed.observations);
    const top = ranked.slice(0, 25);
    const okModules = feed.modules.filter((m) => m.ok).length;
    step({
      kind: "context",
      text: `Reviewed ${feed.observations.length} detections from ${okModules} of ${feed.modules.length} data modules.`,
    });

    const provider = await getProvider();
    let llmError: unknown = null;
    if (provider && top.length) {
      try {
        return await save(
          await llmBriefing(
            provider,
            top,
            feed.observations.length,
            step,
            live,
            opts.trigger,
          ),
        );
      } catch (e) {
        llmError = e;
        console.warn(
          "[tidal] analyst AI run failed:",
          e instanceof Error ? e.message : e,
        );
        step({
          kind: "reasoning",
          text: "AI analysis unavailable for this run; writing an automated digest instead.",
        });
      }
    }
    return await save(
      digestBriefing(
        top,
        feed.observations.length,
        live,
        opts.trigger,
        provider ? llmError : null,
      ),
    );
  } finally {
    g.__tidalAnalystRun = null;
  }
}

async function save(b: Omit<Briefing, "id" | "createdAt">): Promise<Briefing> {
  const r = await getStore().saveReport({
    owner: ANALYST_OWNER,
    type: "briefing",
    title: b.headline.slice(0, 200),
    subject: subjectFor(b),
    payload: b,
  });
  return { ...b, id: r.id, createdAt: r.createdAt };
}

async function llmBriefing(
  provider: NonNullable<Awaited<ReturnType<typeof getProvider>>>,
  top: Observation[],
  reviewed: number,
  step: (s: Omit<AgentStep, "at">) => void,
  live: LiveRun,
  trigger: Briefing["trigger"],
): Promise<Omit<Briefing, "id" | "createdAt">> {
  const results: ToolResult[] = [];
  const callTool = async (name: string, input: unknown) => {
    const tool = getTool(name);
    if (!tool) return { ok: false as const, error: `Unknown tool ${name}` };
    const parsed = tool.input.safeParse(input ?? {});
    if (!parsed.success)
      return {
        ok: false as const,
        error: `Invalid input: ${parsed.error.issues.map((i) => i.message).join("; ")}`,
      };
    try {
      const r = await tool.run(parsed.data);
      results.push(r);
      return { ok: true as const, result: r };
    } catch (e) {
      return {
        ok: false as const,
        error:
          e instanceof CoinGeckoError
            ? e.publicMessage
            : e instanceof Error
              ? e.message
              : "Tool failed",
      };
    }
  };

  const prompt = `Run time: ${new Date().toISOString()}
Current detections from TIDAL's rules (highest priority first):
${digest(top)}

Choose what to investigate, investigate it with tools, then write the briefing.`;

  const run = await provider.runAgent({
    system: ANALYST_SYSTEM,
    prompt,
    schema: BRIEFING_SCHEMA as unknown as Record<string, unknown>,
    maxSteps: 14,
    maxToolCalls: MAX_TOOL_CALLS,
    maxTokens: 12_000,
    effort: "medium",
    callTool,
    onStep: step,
  });
  if (run.refused) throw new Error("The model declined the analyst task.");
  const parsed = BriefingZ.safeParse(run.output);
  if (!parsed.success)
    throw new Error("The analyst returned a briefing in an unexpected format.");
  const b = parsed.data;
  const findings = b.findings.slice(0, MAX_FINDINGS);
  step({
    kind: "write",
    text: `Wrote briefing with ${findings.length} finding${findings.length === 1 ? "" : "s"}.`,
  });

  const metrics = collectMetrics(results, top);
  const text = [
    b.headline,
    b.summary,
    b.marketContext,
    ...findings.flatMap((f) => [
      f.title,
      f.whatHappened,
      f.whyItMatters,
      f.watchNext,
      ...f.evidence.map((e) => e.text),
    ]),
    ...b.caveats,
  ].join("\n");
  return {
    trigger,
    mode: "llm",
    model: run.model,
    headline: b.headline,
    summary: b.summary,
    marketContext: b.marketContext,
    findings,
    caveats: b.caveats,
    trace: live.steps,
    toolCalls: run.toolCalls,
    metrics,
    sources: dedupeSources([
      ...results.flatMap((r) => r.sources),
      ...metrics.flatMap((m) => m.sources),
    ]),
    unverifiedFigures: findUnverifiedFigures(text, [
      ...results.map((r) => r.data),
      top.map((o) => ({
        title: o.title,
        metrics: o.metrics.map((m) => m.value),
      })),
    ]),
    usage: run.usage,
    durationMs: Date.now() - live.startedAt,
    detectionsReviewed: reviewed,
  };
}

/**
 * Metrics for evidence chips, keyed so a chip can never show another asset's
 * figure. Keys like "oi_change_24h" repeat across assets: when the same key
 * carries different values, every copy is kept under a suffixed key (so its
 * sources stay listed) and the bare key is dropped, so an evidence reference
 * to the bare key shows no chip rather than a possibly wrong one.
 */
function collectMetrics(results: ToolResult[], top: Observation[]): Metric[] {
  const byKey = new Map<string, Metric[]>();
  for (const m of [
    ...results.flatMap((r) => r.metrics),
    ...top.flatMap((o) => o.metrics),
  ]) {
    const list = byKey.get(m.key) ?? [];
    if (!list.some((x) => x.value === m.value && x.unit === m.unit))
      list.push(m);
    byKey.set(m.key, list);
  }
  return [...byKey.values()].flatMap((list) =>
    list.length === 1
      ? list
      : list.map((m, i) => ({ ...m, key: `${m.key}@${i}` })),
  );
}

function findingKey(key: string, finding: number): string {
  return `${key}@f${finding}`;
}

/** Fallback without AI: the top detections, unedited and clearly labelled. */
export function digestBriefing(
  top: Observation[],
  reviewed: number,
  live: LiveRun,
  trigger: Briefing["trigger"],
  aiError: unknown,
): Omit<Briefing, "id" | "createdAt"> {
  const picks = top.slice(0, MAX_FINDINGS);
  const findings: BriefingFinding[] = picks.map((o, i) => ({
    title: o.title,
    assets: [o.assetRef?.id ?? o.asset],
    severity: o.severity === "info" ? "low" : o.severity,
    whatHappened: o.explanation,
    whyItMatters: o.detectionLogic,
    evidence: o.metrics.slice(0, 3).map((m) => ({
      text: `${m.label}: ${formatMetric(m.value, m.unit, m.key)}`,
      metricKeys: [findingKey(m.key, i)],
    })),
    watchNext: o.monitorNext[0] ?? "",
  }));
  live.steps.push({
    at: Date.now() - live.startedAt,
    kind: "write",
    text: `Wrote automated digest of the top ${findings.length} detection${findings.length === 1 ? "" : "s"}.`,
  });
  // Each finding's metrics under their own keys: the same metric name on
  // different assets must never resolve to the wrong figure.
  const metrics = picks.flatMap((o, i) =>
    o.metrics.map((m) => ({ ...m, key: findingKey(m.key, i) })),
  );
  return {
    trigger,
    mode: "deterministic",
    model: null,
    headline: picks.length
      ? `${picks.length} situation${picks.length === 1 ? "" : "s"} flagged by TIDAL's detection rules`
      : "No notable situations flagged right now",
    summary: picks.length
      ? "These are the highest-priority detections, ranked by severity and evidence quality. They come straight from TIDAL's rules without AI analysis."
      : "TIDAL's detection rules found nothing above their thresholds in this run.",
    marketContext: "",
    findings,
    caveats: [],
    trace: live.steps,
    toolCalls: [],
    metrics,
    sources: dedupeSources(metrics.flatMap((m) => m.sources)),
    unverifiedFigures: [],
    usage: null,
    durationMs: Date.now() - live.startedAt,
    detectionsReviewed: reviewed,
    notice: aiError
      ? "The AI analyst was unavailable for this run, so this is an automated digest of TIDAL's top detections."
      : "AI analysis isn't enabled on this server, so this is an automated digest of TIDAL's top detections.",
  };
}
