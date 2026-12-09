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

export interface AskResponse {
  mode: "llm" | "deterministic";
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
