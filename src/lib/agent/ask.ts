import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { CoinGeckoError } from "../coingecko/client";
import { dedupeSources, type Metric, type Observation } from "../provenance";
import { getProvider, llmConfig, type LLMProvider } from "./provider";
import { detectIntent, intentToCalls, templateAnswer } from "./router";
import { getTool, type ToolResult } from "./tools";
import type { AskMode, AskResponse, ChatTurn, ToolCallRecord } from "./types";
import { findUnverifiedFigures } from "./verify";

/**
 * Ask TIDAL pipeline:
 *   intent → data retrieval (tools) → deterministic calculations (services)
 *   → structured answer → fabrication check on every AI figure.
 *
 * Answer modes (user-selectable):
 *   - "deterministic": numbers only, templated from tool results. No AI call.
 *   - "ai": the LLM chooses tools and explains; falls back to deterministic
 *     (with a notice) if no credential is configured or the call fails.
 *   - "both": both run in parallel, each with its own data retrieval, and are
 *     returned together (AI primary, deterministic as `companion`).
 */
export async function ask(
  question: string,
  history: ChatTurn[] = [],
  opts: {
    experience?: "beginner" | "intermediate" | "advanced";
    mode?: AskMode;
    /** Admins see the provider's error detail; everyone else a generic notice. */
    detailedErrors?: boolean;
  } = {},
): Promise<AskResponse> {
  const mode = opts.mode ?? "ai";
  const experience = opts.experience ?? "beginner";
  const explain = (e: unknown) =>
    describeLlmError(e, opts.detailedErrors ?? false);

  if (mode === "deterministic") {
    return { ...(await runDeterministic(question)), requestedMode: mode };
  }

  const provider = await getProvider();

  if (mode === "both") {
    const [ai, det] = await Promise.all([
      provider
        ? runLlm(provider, question, history, experience).then(
            (r) => ({ ok: true as const, r }),
            (error: unknown) => ({ ok: false as const, error }),
          )
        : Promise.resolve(null),
      runDeterministic(question),
    ]);
    if (ai?.ok) return { ...ai.r, requestedMode: mode, companion: det };
    // AI side unavailable: show the deterministic answer once, with the reason.
    return {
      ...det,
      requestedMode: mode,
      notice: ai ? explain(ai.error) : NO_LLM_NOTICE,
    };
  }

  if (!provider) {
    return {
      ...(await runDeterministic(question)),
      requestedMode: mode,
      notice: NO_LLM_NOTICE,
    };
  }
  try {
    return {
      ...(await runLlm(provider, question, history, experience)),
      requestedMode: mode,
    };
  } catch (e) {
    return {
      ...(await runDeterministic(question)),
      requestedMode: mode,
      notice: explain(e),
    };
  }
}

const NO_LLM_NOTICE =
  "AI explanations aren't enabled on this server, so this answer was generated deterministically from CoinGecko data.";

const GENERIC_LLM_FAILURE =
  "AI explanations are temporarily unavailable, so this answer was generated deterministically from CoinGecko data.";

/** A tool runner with its own result list, so parallel paths never share data. */
function toolRunner() {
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
  return { results, callTool };
}

/** AI path: the model picks tools and writes the answer; every figure is checked. Throws on LLM failure. */
async function runLlm(
  provider: LLMProvider,
  question: string,
  history: ChatTurn[],
  experience: "beginner" | "intermediate" | "advanced",
): Promise<AskResponse> {
  const generatedAt = new Date().toISOString();
  const { results, callTool } = toolRunner();
  const out = await provider.run(question, history, callTool, experience);
  const text = [
    out.answer.headline,
    out.answer.body,
    ...out.answer.keyPoints.map((k) => k.text),
    ...out.answer.caveats,
  ].join("\n");
  return finalise({
    mode: "llm",
    provider: provider.id,
    model: out.model,
    question,
    answer: out.answer,
    toolCalls: out.toolCalls,
    results,
    generatedAt,
    unverified: findUnverifiedFigures(
      text,
      results.map((r) => r.data),
    ),
  });
}

/** Deterministic path: intent router → tools → templated answer from numbers only. */
async function runDeterministic(question: string): Promise<AskResponse> {
  const generatedAt = new Date().toISOString();
  const { results, callTool } = toolRunner();
  const intent = await detectIntent(question);
  const toolCalls: ToolCallRecord[] = [];
  for (const c of intentToCalls(intent)) {
    const out = await callTool(c.name, c.input);
    toolCalls.push({
      name: c.name,
      input: c.input,
      ok: out.ok,
      error: out.ok ? undefined : out.error,
      retrievedAt: out.ok ? out.result.retrievedAt : undefined,
    });
  }
  if (!results.length) {
    const err =
      toolCalls.find((t) => t.error)?.error ?? "No data could be retrieved.";
    return finalise({
      mode: "deterministic",
      provider: null,
      model: null,
      question,
      answer: {
        headline: "TIDAL could not retrieve data for this question.",
        body: err,
        keyPoints: [],
        caveats: [],
        followUps: ["Try naming a specific coin, sector or token address."],
      },
      toolCalls,
      results,
      generatedAt,
      unverified: [],
    });
  }
  return finalise({
    mode: "deterministic",
    provider: null,
    model: null,
    question,
    answer: templateAnswer(intent, results),
    toolCalls,
    results,
    generatedAt,
    unverified: [],
  });
}

function finalise(x: {
  mode: AskResponse["mode"];
  provider: string | null;
  model: string | null;
  question: string;
  answer: AskResponse["answer"];
  toolCalls: ToolCallRecord[];
  results: ToolResult[];
  generatedAt: string;
  unverified: string[];
  notice?: string;
}): AskResponse {
  const metrics = new Map<string, Metric>();
  const observations = new Map<string, Observation>();
  for (const r of x.results) {
    for (const m of r.metrics) if (!metrics.has(m.key)) metrics.set(m.key, m);
    for (const o of r.observations) observations.set(o.id, o);
  }
  return {
    mode: x.mode,
    provider: x.provider,
    model: x.model,
    question: x.question,
    answer: x.answer,
    toolCalls: x.toolCalls,
    metrics: [...metrics.values()],
    observations: [...observations.values()].slice(0, 12),
    sources: dedupeSources(x.results.flatMap((r) => r.sources)),
    unverifiedFigures: x.unverified,
    generatedAt: x.generatedAt,
    notice: x.notice,
  };
}

function describeLlmError(e: unknown, detailed: boolean): string {
  // Server log only: status and the API's error message (never credentials).
  console.warn(
    "[tidal] AI explanation failed:",
    e instanceof Anthropic.APIError
      ? `${e.status ?? "?"} ${e.message}`
      : e instanceof Error
        ? e.message
        : e,
  );
  if (!detailed) return GENERIC_LLM_FAILURE;
  const prefix =
    "The AI explanation layer failed, so this answer was generated deterministically. ";
  if (e instanceof Anthropic.AuthenticationError)
    return (
      prefix +
      "The Anthropic credential was rejected — check ANTHROPIC_API_KEY or run `ant auth login`."
    );
  if (e instanceof Anthropic.RateLimitError)
    return prefix + "The Anthropic API rate limit was reached.";
  if (e instanceof Anthropic.APIConnectionError)
    return prefix + "Could not reach the Anthropic API.";
  if (e instanceof Anthropic.BadRequestError)
    return (
      prefix +
      `The Anthropic API rejected the request (400): ${apiErrorMessage(e)}`
    );
  if (e instanceof Anthropic.APIError)
    return prefix + `Anthropic API error (${e.status ?? "unknown"}).`;
  if (llmConfig().credentialHint === "sdk-default")
    return (
      prefix +
      "No Anthropic credential was found. Run `ant auth login` or set ANTHROPIC_API_KEY."
    );
  return prefix + (e instanceof Error ? e.message : "");
}

/** The human-readable message from an API error body, if present. */
function apiErrorMessage(e: InstanceType<typeof Anthropic.APIError>): string {
  const body = e.error as { error?: { message?: string } } | undefined;
  return (body?.error?.message ?? e.message).slice(0, 300);
}
