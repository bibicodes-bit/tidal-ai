import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { LLMProvider, LLMRunResult } from "./provider";
import { TOOLS } from "./tools";
import type {
  AgentRunResult,
  AgentSpec,
  AskAnswer,
  ChatTurn,
  ToolCallRecord,
} from "./types";

const SYSTEM = `You are TIDAL, a crypto market intelligence analyst. You explain market data; you never invent it.

Rules:
- Every number you state must come from a tool result in this conversation. Never estimate, extrapolate or recall figures from memory. If data is missing, say it is unavailable.
- Call tools to retrieve data before answering. Resolve asset names with search_assets when unsure of the CoinGecko id.
- Open interest measures open contracts; it does NOT show whether traders are long or short. Never claim to know liquidation levels or liquidation events.
- Funding rates are percent per funding interval (commonly 8h).
- DEX pool reserves are not executable order-book depth.
- Never describe a token as "safe". Passing checks reduces specific risks only.
- Do not invent partnerships, users, revenue or news. CoinGecko provides market data, not news.
- "Confidence" in TIDAL observations describes evidence quality, not a forecast. Do not make price predictions or give personalised financial advice.
- Be concise and plain-spoken. Explain jargon briefly for beginners.
- In keyPoints.metricKeys, list the metric "key" values from tool results that support each point.`;

const ANSWER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "body", "keyPoints", "caveats", "followUps"],
  properties: {
    headline: { type: "string", description: "One-sentence direct answer." },
    body: {
      type: "string",
      description: "2–4 short paragraphs of explanation in plain language.",
    },
    keyPoints: {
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
    caveats: { type: "array", items: { type: "string" } },
    followUps: {
      type: "array",
      items: { type: "string" },
      description: "Up to 3 useful follow-up questions.",
    },
  },
} as const;

const AnswerZ = z.object({
  headline: z.string(),
  body: z.string(),
  keyPoints: z.array(
    z.object({ text: z.string(), metricKeys: z.array(z.string()) }),
  ),
  caveats: z.array(z.string()),
  followUps: z.array(z.string()),
});

function toolSchemas() {
  return TOOLS.map((t) => {
    const schema = z.toJSONSchema(t.input, { io: "input" }) as Record<
      string,
      unknown
    >;
    delete schema.$schema;
    return {
      name: t.name,
      description: t.description,
      input_schema: schema as Anthropic.Beta.Messages.BetaTool.InputSchema,
    };
  });
}

/** Tool results larger than this are trimmed before the model sees them
 *  (the figure check still uses the full data). Keeps token costs bounded. */
const MAX_TOOL_RESULT_CHARS = 14_000;

type Msg = Anthropic.Beta.Messages.BetaMessageParam;
type Block = Anthropic.Beta.Messages.BetaContentBlockParam;

/**
 * Shared agent loop: the model reasons, calls tools, reads results and
 * repeats until it returns structured output matching the schema.
 *
 * Cost controls: the stable prefix (tools + system rules) and the growing
 * conversation are prompt-cached between steps; oversized tool results are
 * trimmed; steps and tool calls are capped.
 */
export async function runToolLoop(
  client: Anthropic,
  model: string,
  spec: AgentSpec,
): Promise<AgentRunResult> {
  const messages: Msg[] = [
    ...(spec.history ?? []).slice(-6).map((h) => ({
      role: h.role,
      content: h.content,
    })),
    { role: "user", content: spec.prompt },
  ];
  const toolCalls: ToolCallRecord[] = [];
  const usage = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    modelCalls: 0,
  };
  const tools = toolSchemas();
  const maxToolCalls = spec.maxToolCalls ?? Infinity;
  // Moving cache breakpoint on the latest message (the API allows 4 in total).
  let marked: { cache_control?: unknown } | null = null;
  const markLatest = () => {
    if (marked) delete marked.cache_control;
    const last = messages[messages.length - 1];
    if (typeof last.content === "string")
      last.content = [{ type: "text", text: last.content }];
    const blocks = last.content as Block[];
    const block = blocks[blocks.length - 1] as { cache_control?: unknown };
    block.cache_control = { type: "ephemeral" };
    marked = block;
  };

  for (let step = 0; step < spec.maxSteps; step++) {
    markLatest();
    const res = await client.beta.messages.create({
      model,
      max_tokens: spec.maxTokens ?? 8000,
      system: [
        {
          type: "text",
          text: spec.system,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages,
      tools,
      thinking: { type: "adaptive" },
      output_config: {
        effort: spec.effort ?? "medium",
        format: { type: "json_schema", schema: spec.schema },
      },
      // Server-side fallbacks keep runs going if the primary model is overloaded.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    usage.modelCalls++;
    usage.inputTokens +=
      res.usage.input_tokens +
      (res.usage.cache_read_input_tokens ?? 0) +
      (res.usage.cache_creation_input_tokens ?? 0);
    usage.cacheReadTokens += res.usage.cache_read_input_tokens ?? 0;
    usage.outputTokens += res.usage.output_tokens;

    messages.push({ role: "assistant", content: res.content as Block[] });

    // Surface the agent's visible reasoning between tool calls.
    for (const b of res.content) {
      const text =
        b.type === "thinking"
          ? b.thinking
          : b.type === "text" && res.stop_reason === "tool_use"
            ? b.text
            : "";
      if (text.trim())
        spec.onStep?.({ kind: "reasoning", text: text.trim().slice(0, 600) });
    }

    if (res.stop_reason === "refusal")
      return {
        output: null,
        toolCalls,
        model: res.model,
        usage,
        refused: true,
      };
    if (res.stop_reason === "pause_turn") continue;
    if (res.stop_reason === "tool_use") {
      const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
      for (const block of res.content) {
        if (block.type !== "tool_use") continue;
        if (toolCalls.length >= maxToolCalls) {
          results.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify({
              error:
                "Tool budget reached. Write your final answer now from the data you have.",
            }),
            is_error: true,
          });
          continue;
        }
        const out = await spec.callTool(block.name, block.input);
        toolCalls.push({
          name: block.name,
          input: block.input,
          ok: out.ok,
          error: out.ok ? undefined : out.error,
          retrievedAt: out.ok ? out.result.retrievedAt : undefined,
        });
        spec.onStep?.({
          kind: "tool",
          tool: block.name,
          input: block.input,
          ok: out.ok,
          error: out.ok ? undefined : out.error,
        });
        let content = out.ok
          ? JSON.stringify(out.result.data)
          : JSON.stringify({ error: out.error });
        if (content.length > MAX_TOOL_RESULT_CHARS)
          content =
            content.slice(0, MAX_TOOL_RESULT_CHARS) +
            " …[truncated: ask a narrower question or use a more specific tool]";
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          content,
          is_error: !out.ok,
        });
      }
      messages.push({ role: "user", content: results });
      continue;
    }

    if (res.stop_reason === "max_tokens")
      throw new Error("The model ran out of output tokens before finishing.");
    const text = res.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("");
    return {
      output: safeJson(text),
      toolCalls,
      model: res.model,
      usage,
      refused: false,
    };
  }
  throw new Error("The agent needed too many steps to finish.");
}

const SYSTEM_EXPERIENCE = (experience: string) =>
  experience === "beginner"
    ? "Define jargon in plain words."
    : experience === "advanced"
      ? "Be terse; skip basic definitions."
      : "Briefly explain less common terms.";

export class AnthropicProvider implements LLMProvider {
  id = "anthropic";
  private client = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  constructor(public model: string) {}

  /** Ask TIDAL: answer one question. */
  async run(
    question: string,
    history: ChatTurn[],
    callTool: Parameters<LLMProvider["run"]>[2],
    experience: Parameters<LLMProvider["run"]>[3],
  ): Promise<LLMRunResult> {
    const r = await runToolLoop(this.client, this.model, {
      system: `${SYSTEM}\n\nThe user describes their experience level as: ${experience}. ${SYSTEM_EXPERIENCE(experience)}`,
      prompt: question,
      history,
      schema: ANSWER_SCHEMA as unknown as Record<string, unknown>,
      maxSteps: 8,
      callTool,
    });
    if (r.refused)
      return {
        answer: plain(
          "TIDAL could not answer this question.",
          "The model declined this request. Try rephrasing it as a question about market data.",
        ),
        toolCalls: r.toolCalls,
        model: r.model,
      };
    const parsed = AnswerZ.safeParse(r.output);
    if (!parsed.success)
      throw new Error("The model returned an answer in an unexpected format.");
    return {
      answer: { ...parsed.data, followUps: parsed.data.followUps.slice(0, 3) },
      toolCalls: r.toolCalls,
      model: r.model,
    };
  }

  /** Generic multi-step task (the autonomous analyst). */
  runAgent(spec: AgentSpec): Promise<AgentRunResult> {
    return runToolLoop(this.client, this.model, spec);
  }
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function plain(headline: string, body: string): AskAnswer {
  return { headline, body, keyPoints: [], caveats: [], followUps: [] };
}

/** The shared factual rules, reused by the analyst's system prompt. */
export const TIDAL_RULES = SYSTEM;
