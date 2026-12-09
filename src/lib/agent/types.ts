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
