import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Observation } from "@/lib/provenance";

// ── Fakes ────────────────────────────────────────────────────────────────
const metric = (key: string, value: number) => ({
  key,
  label: key,
  value,
  unit: "pct" as const,
  methodology: "test",
  sources: [{ endpoint: "/test", retrievedAt: "2026-12-10T00:00:00.000Z" }],
});
const obs = (
  id: string,
  severity: Observation["severity"],
  score: number,
): Observation =>
  ({
    id,
    ruleId: "r",
    title: `${id} title`,
    asset: id.toUpperCase(),
    assetRef: { kind: "coin", id },
    category: "derivatives",
    severity,
    detectedAt: "2026-12-10T00:00:00.000Z",
    confidence: { level: "medium", score, reasons: [] },
    detectionLogic: `${id} rule fired`,
    metrics: [metric(`${id}_oi`, 12.5)],
    explanation: `${id} explanation`,
    monitorNext: [`watch ${id}`],
    dataSources: [],
  }) as unknown as Observation;

let feedObs: Observation[] = [];
vi.mock("@/lib/services/feed", () => ({
  getIntelligenceFeed: vi.fn(async () => ({
    observations: feedObs,
    modules: [{ id: "d", label: "D", ok: true, count: feedObs.length }],
    generatedAt: "2026-12-10T00:00:00.000Z",
  })),
}));

const saved: {
  id: string;
  createdAt: string;
  type: string;
  payload: unknown;
}[] = [];
vi.mock("@/lib/store", () => ({
  getStore: () => ({
    saveReport: vi.fn(async (r: { type: string; payload: unknown }) => {
      const row = {
        ...r,
        id: `00000000-0000-0000-0000-00000000000${saved.length}`,
        createdAt: new Date().toISOString(),
      };
      saved.unshift(row);
      return row;
    }),
    listReports: vi.fn(async () =>
      saved.map((r) => ({ ...r, payload: undefined })),
    ),
    getReport: vi.fn(
      async (_o: string, id: string) => saved.find((s) => s.id === id) ?? null,
    ),
  }),
}));

const toolRun = vi.fn(async () => ({
  data: { open_interest_change: 12.5 },
  metrics: [metric("oi_change_24h", 12.5)],
  observations: [],
  sources: [
    { endpoint: "/derivatives", retrievedAt: "2026-12-10T00:00:00.000Z" },
  ],
  retrievedAt: "2026-12-10T00:00:00.000Z",
}));
vi.mock("@/lib/agent/tools", () => ({
  getTool: () => ({
    input: { safeParse: (x: unknown) => ({ success: true, data: x }) },
    run: toolRun,
  }),
  TOOLS: [],
}));

let provider: { runAgent: ReturnType<typeof vi.fn> } | null = null;
vi.mock("@/lib/agent/provider", () => ({
  getProvider: vi.fn(async () =>
    provider ? { id: "anthropic", model: "test-model", ...provider } : null,
  ),
}));

import {
  AnalystBusyError,
  analystIntervalMinutes,
  rankObservations,
  runAnalyst,
} from "@/lib/agent/analyst";

const briefingJson = (headline: string, findings = 1) => ({
  headline,
  summary: "Summary.",
  marketContext: "Context.",
  findings: Array.from({ length: findings }, (_, i) => ({
    title: `Finding ${i}`,
    assets: ["solana"],
    severity: "high",
    whatHappened: "Open interest rose 12.5%.",
    whyItMatters: "More exposure.",
    evidence: [{ text: "OI change 12.5%", metricKeys: ["oi_change_24h"] }],
    watchNext: "Funding.",
  })),
  caveats: [],
});

/** Fake model: calls one tool through the real callTool, then answers. */
function agentReturns(output: unknown) {
  provider = {
    runAgent: vi.fn(
      async (spec: {
        callTool: (n: string, i: unknown) => Promise<unknown>;
        onStep?: (s: unknown) => void;
      }) => {
        spec.onStep?.({
          kind: "reasoning",
          text: "SOL looks most important; checking derivatives.",
        });
        await spec.callTool("get_derivatives_asset", { id: "solana" });
        spec.onStep?.({
          kind: "tool",
          tool: "get_derivatives_asset",
          input: { id: "solana" },
          ok: true,
        });
        return {
          output,
          toolCalls: [
            {
              name: "get_derivatives_asset",
              input: { id: "solana" },
              ok: true,
            },
          ],
          model: "test-model",
          usage: {
            inputTokens: 1000,
            outputTokens: 200,
            cacheReadTokens: 600,
            modelCalls: 2,
          },
          refused: false,
        };
      },
    ),
  };
}

beforeEach(() => {
  saved.length = 0;
  feedObs = [
    obs("low1", "low", 0.9),
    obs("high1", "high", 0.5),
    obs("high2", "high", 0.8),
    obs("med1", "medium", 0.7),
  ];
  provider = null;
  toolRun.mockClear();
  delete process.env.TIDAL_ANALYST_INTERVAL_MINUTES;
});

describe("autonomous analyst", () => {
  it("ranks detections by severity, then evidence quality", () => {
    expect(rankObservations(feedObs).map((o) => o.id)).toEqual([
      "high2",
      "high1",
      "med1",
      "low1",
    ]);
  });

  it("AI run: investigates with tools, records a trace and saves the briefing", async () => {
    agentReturns(briefingJson("SOL open interest is climbing"));
    const b = await runAnalyst({ trigger: "manual" });
    expect(b.mode).toBe("llm");
    expect(b.headline).toBe("SOL open interest is climbing");
    expect(toolRun).toHaveBeenCalledTimes(1);
    expect(b.trace.map((s) => s.kind)).toEqual([
      "context",
      "reasoning",
      "tool",
      "write",
    ]);
    expect(b.unverifiedFigures).toEqual([]);
    expect(b.usage?.modelCalls).toBe(2);
    expect(b.metrics.some((m) => m.key === "oi_change_24h")).toBe(true);
    expect(saved).toHaveLength(1);
    // The prompt contains the ranked detections, highest first.
    const spec = provider!.runAgent.mock.calls[0][0] as {
      prompt: string;
      maxToolCalls: number;
    };
    expect(spec.prompt.indexOf("high2")).toBeLessThan(
      spec.prompt.indexOf("low1"),
    );
    expect(spec.maxToolCalls).toBe(10);
  });

  it("flags figures the agent did not retrieve, and caps findings at 3", async () => {
    const out = briefingJson("Open interest jumped 87.3%", 5);
    agentReturns(out);
    const b = await runAnalyst({ trigger: "schedule" });
    expect(b.findings).toHaveLength(3);
    expect(b.unverifiedFigures.join(" ")).toContain("87.3");
  });

  it("falls back to a labelled digest when the AI run fails", async () => {
    provider = {
      runAgent: vi.fn(async () => {
        throw new Error("credit balance too low");
      }),
    };
    const b = await runAnalyst({ trigger: "schedule" });
    expect(b.mode).toBe("deterministic");
    expect(b.notice).toMatch(/unavailable for this run/);
    expect(b.notice).not.toContain("credit");
    expect(b.findings.map((f) => f.title)).toEqual([
      "high2 title",
      "high1 title",
      "med1 title",
    ]);
  });

  it("writes a digest saying AI is off when no provider is configured", async () => {
    const b = await runAnalyst({ trigger: "schedule" });
    expect(b.mode).toBe("deterministic");
    expect(b.notice).toMatch(/isn't enabled/);
    expect(b.findings[0].evidence[0].metricKeys).toEqual(["high2_oi@f0"]);
  });

  it("digest evidence always resolves to its own finding's figure", async () => {
    // Same metric key on different assets, different values.
    feedObs = [
      { ...obs("aaa", "high", 0.9), metrics: [metric("oi_change_24h", 30.37)] },
      { ...obs("bbb", "high", 0.8), metrics: [metric("oi_change_24h", 22.86)] },
    ] as Observation[];
    const b = await runAnalyst({ trigger: "schedule" });
    const byKey = new Map(b.metrics.map((m) => [m.key, m.value]));
    const shown = b.findings.map((f) => byKey.get(f.evidence[0].metricKeys[0]));
    expect(shown).toEqual([30.37, 22.86]);
  });

  it("AI run: a metric key with conflicting values gets no bare-key chip", async () => {
    feedObs = [
      { ...obs("aaa", "high", 0.9), metrics: [metric("oi_change_24h", 30.37)] },
    ] as Observation[];
    agentReturns(briefingJson("Open interest is climbing"));
    const b = await runAnalyst({ trigger: "manual" });
    // Tool result says 12.5, the detection says 30.37: both kept, bare key dropped.
    expect(b.metrics.some((m) => m.key === "oi_change_24h")).toBe(false);
    expect(b.metrics.map((m) => m.value).sort()).toEqual([12.5, 30.37]);
  });

  it("runs one at a time", async () => {
    let release!: () => void;
    provider = {
      runAgent: vi.fn(
        () =>
          new Promise((res) => {
            release = () =>
              res({
                output: briefingJson("x"),
                toolCalls: [],
                model: "m",
                usage: {
                  inputTokens: 0,
                  outputTokens: 0,
                  cacheReadTokens: 0,
                  modelCalls: 1,
                },
                refused: false,
              });
          }),
      ),
    };
    const first = runAnalyst({ trigger: "manual" });
    await vi.waitFor(() => expect(provider!.runAgent).toHaveBeenCalled());
    await expect(runAnalyst({ trigger: "manual" })).rejects.toBeInstanceOf(
      AnalystBusyError,
    );
    release();
    await expect(first).resolves.toMatchObject({ mode: "llm" });
  });

  it("reads the schedule setting (default 6 hours, 0 turns it off, minimum 30 minutes)", () => {
    expect(analystIntervalMinutes()).toBe(360);
    process.env.TIDAL_ANALYST_INTERVAL_MINUTES = "0";
    expect(analystIntervalMinutes()).toBe(0);
    process.env.TIDAL_ANALYST_INTERVAL_MINUTES = "5";
    expect(analystIntervalMinutes()).toBe(30);
  });
});
