import type { Metric, Observation, Source } from "../provenance";

export interface AskAnswer {
  headline: string;
  body: string;
  keyPoints: { text: string; metricKeys: string[] }[];
  caveats: string[];
  followUps: string[];
}

export interface ToolCallRecord {
  name: string;
  input: unknown;
  ok: boolean;
  error?: string;
  retrievedAt?: string;
}

/** What the user asked for: numbers-only, AI explanation, or both side by side. */
export type AskMode = "deterministic" | "ai" | "both";
export const ASK_MODES: readonly AskMode[] = ["deterministic", "ai", "both"];

export interface AskResponse {
  /** How this answer was actually produced. */
  mode: "llm" | "deterministic";
  /** The answer mode the user selected. */
  requestedMode?: AskMode;
  /** In "both" mode: the deterministic answer shown alongside the AI one. */
  companion?: AskResponse;
  provider: string | null;
  model: string | null;
  question: string;
  answer: AskAnswer;
  toolCalls: ToolCallRecord[];
  metrics: Metric[];
  observations: Observation[];
  sources: Source[];
  unverifiedFigures: string[];
  generatedAt: string;
  notice?: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** One observable step of an agent run (shown to users as the agent's trace). */
export interface AgentStep {
  /** Milliseconds since the run started. */
  at: number;
  kind: "context" | "reasoning" | "tool" | "write";
  text?: string;
  tool?: string;
  input?: unknown;
  ok?: boolean;
  error?: string;
}

export interface AgentUsage {
  inputTokens: number;
  outputTokens: number;
  /** Input tokens served from the prompt cache (billed at a fraction). */
  cacheReadTokens: number;
  modelCalls: number;
}

export type CallTool = (
  name: string,
  input: unknown,
) => Promise<
  | { ok: true; result: import("./tools").ToolResult }
  | { ok: false; error: string }
>;

/** A generic tool-using task: system rules, a goal, and a JSON output schema. */
export interface AgentSpec {
  system: string;
  prompt: string;
  history?: ChatTurn[];
  /** JSON schema for the final structured output. */
  schema: Record<string, unknown>;
  /** Maximum model calls. */
  maxSteps: number;
  /** Maximum tool calls; further requests are refused so the agent wraps up. */
  maxToolCalls?: number;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  callTool: CallTool;
  onStep?: (step: Omit<AgentStep, "at">) => void;
}

export interface AgentRunResult {
  /** Parsed JSON matching the schema (caller validates). */
  output: unknown;
  toolCalls: ToolCallRecord[];
  model: string;
  usage: AgentUsage;
  refused: boolean;
}
