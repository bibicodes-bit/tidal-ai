import "server-only";
import type { ToolResult } from "./tools";
import type {
  AgentRunResult,
  AgentSpec,
  AskAnswer,
  ChatTurn,
  ToolCallRecord,
} from "./types";

/**
 * LLM provider abstraction. A provider receives the question and a
 * `callTool` function; it decides which tools to call and writes the
 * explanation. All figures come from the tools.
 *
 * Configure with:
 *   TIDAL_LLM_PROVIDER = anthropic | none        (default: anthropic when a credential is present)
 *   TIDAL_LLM_MODEL    = model id                 (default: claude-opus-5-5)
 */
export interface LLMRunResult {
  answer: AskAnswer;
  toolCalls: ToolCallRecord[];
  model: string;
}

export interface LLMProvider {
  id: string;
  model: string;
  run(
    question: string,
    history: ChatTurn[],
    callTool: (
      name: string,
      input: unknown,
    ) => Promise<
      { ok: true; result: ToolResult } | { ok: false; error: string }
    >,
    experience: "beginner" | "intermediate" | "advanced",
  ): Promise<LLMRunResult>;
  /** Run a generic multi-step tool-using task (used by the autonomous analyst). */
  runAgent(spec: AgentSpec): Promise<AgentRunResult>;
}

export function llmConfig() {
  const explicit = (process.env.TIDAL_LLM_PROVIDER ?? "").trim().toLowerCase();
  const hasKey = Boolean(
    process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN,
  );
  const provider =
    explicit === "none"
      ? null
      : explicit === "anthropic" || (!explicit && hasKey)
        ? "anthropic"
        : null;
  return {
    provider,
    model: process.env.TIDAL_LLM_MODEL?.trim() || "claude-opus-5-5",
    // With TIDAL_LLM_PROVIDER=anthropic and no env key, the SDK may still find
    // credentials from `ant auth login`; failures degrade to deterministic mode.
    credentialHint: hasKey
      ? "env"
      : explicit === "anthropic"
        ? "sdk-default"
        : "missing",
  };
}

/** Public status — never includes secret values. */
export function llmStatus() {
  const c = llmConfig();
  return {
    provider: c.provider,
    model: c.provider ? c.model : null,
    configured: Boolean(c.provider),
    mode: c.provider ? "llm" : "deterministic",
    howToEnable: c.provider
      ? null
      : "Run `ant auth login` and set TIDAL_LLM_PROVIDER=anthropic, or set ANTHROPIC_API_KEY in .env.local, then restart the server.",
  };
}

export async function getProvider(): Promise<LLMProvider | null> {
  const c = llmConfig();
  if (c.provider === "anthropic") {
    const { AnthropicProvider } = await import("./anthropic");
    return new AnthropicProvider(c.model);
  }
  return null;
}
