import { beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.fn();
let providerAvailable = true;

vi.mock("@/lib/agent/provider", () => ({
  getProvider: vi.fn(async () =>
    providerAvailable ? { id: "anthropic", model: "test-model", run } : null,
  ),
  llmConfig: () => ({
    provider: providerAvailable ? "anthropic" : null,
    model: "test-model",
    credentialHint: "env",
  }),
}));

const toolRun = vi.fn(async () => ({
  data: { price_usd: 100 },
  metrics: [],
  observations: [],
  sources: [],
  retrievedAt: "2026-12-09T00:00:00.000Z",
}));
vi.mock("@/lib/agent/tools", () => ({
  getTool: () => ({
    input: { safeParse: (x: unknown) => ({ success: true, data: x }) },
    run: toolRun,
  }),
}));

vi.mock("@/lib/agent/router", () => ({
  detectIntent: vi.fn(async () => ({ kind: "market" })),
  intentToCalls: () => [{ name: "get_market_overview", input: {} }],
  templateAnswer: () => ({
    headline: "Template headline",
    body: "",
    keyPoints: [],
    caveats: [],
    followUps: [],
  }),
}));

import { ask } from "@/lib/agent/ask";

/** Fake LLM: calls one tool, then answers with the given text. */
function llmAnswers(headline: string) {
  run.mockImplementation(
    async (
      _q: string,
      _h: unknown,
      callTool: (n: string, i: unknown) => Promise<unknown>,
    ) => {
      await callTool("get_market_overview", {});
      return {
        model: "test-model",
        toolCalls: [{ name: "get_market_overview", input: {}, ok: true }],
        answer: {
          headline,
          body: "",
          keyPoints: [],
          caveats: [],
          followUps: [],
        },
      };
    },
  );
}

describe("Ask TIDAL answer modes", () => {
  beforeEach(() => {
    providerAvailable = true;
    run.mockReset();
    toolRun.mockClear();
  });

  it("deterministic mode never calls the AI and shows no fallback notice", async () => {
    llmAnswers("AI headline");
    const r = await ask("market today?", [], { mode: "deterministic" });
    expect(run).not.toHaveBeenCalled();
    expect(r.mode).toBe("deterministic");
    expect(r.requestedMode).toBe("deterministic");
    expect(r.notice).toBeUndefined();
    expect(r.companion).toBeUndefined();
  });

  it("ai mode returns the AI answer only", async () => {
    llmAnswers("Price is 100 USD");
    const r = await ask("market today?", [], { mode: "ai" });
    expect(r.mode).toBe("llm");
    expect(r.companion).toBeUndefined();
    expect(r.unverifiedFigures).toEqual([]);
  });

  it("both mode returns the AI answer with an independent deterministic companion", async () => {
    llmAnswers("Price is 100 USD");
    const r = await ask("market today?", [], { mode: "both" });
    expect(r.mode).toBe("llm");
    expect(r.requestedMode).toBe("both");
    expect(r.companion?.mode).toBe("deterministic");
    expect(r.companion?.answer.headline).toBe("Template headline");
    expect(r.companion?.toolCalls).toHaveLength(1);
    expect(toolRun).toHaveBeenCalledTimes(2); // one retrieval per path
  });

  it("flags AI figures missing from data without affecting the deterministic companion", async () => {
    llmAnswers("Price is 4,321 USD");
    const r = await ask("market today?", [], { mode: "both" });
    expect(r.unverifiedFigures.length).toBeGreaterThan(0);
    expect(r.companion?.unverifiedFigures).toEqual([]);
  });

  it("both mode without an AI credential shows the deterministic answer once, with a notice", async () => {
    providerAvailable = false;
    const r = await ask("market today?", [], { mode: "both" });
    expect(r.mode).toBe("deterministic");
    expect(r.companion).toBeUndefined();
    expect(r.notice).toMatch(/aren't enabled on this server/i);
    expect(r.notice).not.toMatch(/ANTHROPIC|ant auth/);
  });

  it("ai mode falls back with a generic notice for regular users", async () => {
    run.mockRejectedValue(new Error("boom: internal detail"));
    const r = await ask("market today?", [], { mode: "ai" });
    expect(r.mode).toBe("deterministic");
    expect(r.notice).toMatch(/temporarily unavailable/i);
    expect(r.notice).not.toContain("internal detail");
  });

  it("admins see the underlying AI error detail", async () => {
    run.mockRejectedValue(new Error("boom: internal detail"));
    const r = await ask("market today?", [], {
      mode: "ai",
      detailedErrors: true,
    });
    expect(r.notice).toContain("internal detail");
  });
});
