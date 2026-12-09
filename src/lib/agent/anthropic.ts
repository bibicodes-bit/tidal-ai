import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { LLMProvider, LLMRunResult } from "./provider";
import { TOOLS } from "./tools";
import type { AskAnswer, ChatTurn, ToolCallRecord } from "./types";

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

const MAX_STEPS = 8;

export class AnthropicProvider implements LLMProvider {
  id = "anthropic";
  private client = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  constructor(public model: string) {}

  async run(
    question: string,
    history: ChatTurn[],
    callTool: Parameters<LLMProvider["run"]>[2],
    experience: Parameters<LLMProvider["run"]>[3],
  ): Promise<LLMRunResult> {
    const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
      ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
      { role: "user", content: question },
    ];
    const toolCalls: ToolCallRecord[] = [];
    const tools = toolSchemas();

    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 8000,
        system: `${SYSTEM}\n\nThe user describes their experience level as: ${experience}. ${experience === "beginner" ? "Define jargon in plain words." : experience === "advanced" ? "Be terse; skip basic definitions." : "Briefly explain less common terms."}`,
        messages,
        tools,
        thinking: { type: "adaptive" },
        output_config: {
          effort: "medium",
          format: {
            type: "json_schema",
            schema: ANSWER_SCHEMA as unknown as Record<string, unknown>,
          },
        },
        // Server-side fallbacks keep answers flowing if the primary model is overloaded.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });

      messages.push({
        role: "assistant",
        content: res.content as Anthropic.Beta.Messages.BetaContentBlockParam[],
      });

      if (res.stop_reason === "refusal") {
        return {
          answer: plain(
            "TIDAL could not answer this question.",
            "The model declined this request. Try rephrasing it as a question about market data.",
          ),
          toolCalls,
          model: res.model,
        };
      }
      if (res.stop_reason === "pause_turn") continue;
      if (res.stop_reason === "tool_use") {
        const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
        for (const block of res.content) {
          if (block.type !== "tool_use") continue;
          const out = await callTool(block.name, block.input);
          toolCalls.push({
            name: block.name,
            input: block.input,
            ok: out.ok,
            error: out.ok ? undefined : out.error,
            retrievedAt: out.ok ? out.result.retrievedAt : undefined,
          });
          results.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: out.ok
              ? JSON.stringify(out.result.data)
              : JSON.stringify({ error: out.error }),
            is_error: !out.ok,
          });
        }
        messages.push({ role: "user", content: results });
        continue;
      }

      const text = res.content
        .flatMap((b) => (b.type === "text" ? [b.text] : []))
        .join("");
      if (res.stop_reason === "max_tokens")
        throw new Error("The model ran out of output tokens before finishing.");
      const parsed = AnswerZ.safeParse(safeJson(text));
      if (!parsed.success)
        throw new Error(
          "The model returned an answer in an unexpected format.",
        );
      return {
        answer: {
          ...parsed.data,
          followUps: parsed.data.followUps.slice(0, 3),
        },
        toolCalls,
        model: res.model,
      };
    }
    throw new Error(
      "The assistant needed too many steps to answer. Try a narrower question.",
    );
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
