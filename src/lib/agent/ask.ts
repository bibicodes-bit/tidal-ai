import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { CoinGeckoError } from "../coingecko/client";
import { dedupeSources, type Metric, type Observation } from "../provenance";
import { getProvider, llmConfig } from "./provider";
import { detectIntent, intentToCalls, templateAnswer } from "./router";
import { getTool, type ToolResult } from "./tools";
import type { AskResponse, ChatTurn, ToolCallRecord } from "./types";
import { findUnverifiedFigures } from "./verify";

/**
 * Ask TIDAL pipeline:
 *   intent → data retrieval (tools) → deterministic calculations (services)
 *   → structured answer (LLM explanation, or templated if no LLM)
 *   → fabrication check on every figure.
 */
export async function ask(
  question: string,
  history: ChatTurn[] = [],
  opts: { experience?: "beginner" | "intermediate" | "advanced" } = {},
): Promise<AskResponse> {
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

  const generatedAt = new Date().toISOString();
  let notice: string | undefined;
  const provider = await getProvider();

  if (provider) {
    try {
      const out = await provider.run(
        question,
        history,
        callTool,
        opts.experience ?? "beginner",
      );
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
    } catch (e) {
      notice = describeLlmError(e);
      results.length = 0;
    }
  } else {
    notice =
      "AI explanations are off because no LLM credential is configured. Answers below are generated deterministically from CoinGecko data.";
  }

  // Deterministic fallback.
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
      notice,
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
    notice,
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

function describeLlmError(e: unknown): string {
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
  if (e instanceof Anthropic.APIError)
    return prefix + `Anthropic API error (${e.status ?? "unknown"}).`;
  if (llmConfig().credentialHint === "sdk-default")
    return (
      prefix +
      "No Anthropic credential was found. Run `ant auth login` or set ANTHROPIC_API_KEY."
    );
  return prefix + (e instanceof Error ? e.message : "");
}
