import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/agent/tools", () => ({ TOOLS: [], getTool: () => null }));

import { runToolLoop } from "@/lib/agent/anthropic";

type Req = { messages: { role: string; content: unknown }[]; system: unknown };

/** Fake Anthropic client returning scripted responses and recording requests. */
function fakeClient(responses: unknown[]) {
  const requests: Req[] = [];
  const create = vi.fn(async (req: Req) => {
    requests.push(JSON.parse(JSON.stringify(req)));
    return responses.shift();
  });
  return { client: { beta: { messages: { create } } }, requests, create };
}

const usage = {
  input_tokens: 100,
  output_tokens: 20,
  cache_read_input_tokens: 50,
  cache_creation_input_tokens: 0,
};
const toolUse = (ids: string[]) => ({
  model: "m",
  stop_reason: "tool_use",
  usage,
  content: [
    { type: "text", text: "Checking the data first." },
    ...ids.map((id) => ({
      type: "tool_use",
      id,
      name: "get_market_overview",
      input: {},
    })),
  ],
});
const final = (obj: unknown) => ({
  model: "m",
  stop_reason: "end_turn",
  usage,
  content: [{ type: "text", text: JSON.stringify(obj) }],
});

const okTool = (data: unknown) =>
  vi.fn(async () => ({
    ok: true as const,
    result: {
      data,
      metrics: [],
      observations: [],
      sources: [],
      retrievedAt: "t",
    },
  }));

function cacheMarkers(req: Req) {
  return JSON.stringify(req.messages).split('"cache_control"').length - 1;
}

describe("shared agent loop", () => {
  it("enforces the tool budget, then lets the model finish", async () => {
    const { client, requests } = fakeClient([
      toolUse(["a", "b", "c"]),
      final({ done: true }),
    ]);
    const callTool = okTool({ x: 1 });
    const r = await runToolLoop(client as never, "m", {
      system: "s",
      prompt: "p",
      schema: {},
      maxSteps: 5,
      maxToolCalls: 2,
      callTool,
    });
    expect(callTool).toHaveBeenCalledTimes(2);
    expect(r.output).toEqual({ done: true });
    const results = requests[1].messages.at(-1)!.content as {
      is_error: boolean;
      content: string;
    }[];
    expect(results[2].is_error).toBe(true);
    expect(results[2].content).toMatch(/Tool budget reached/);
  });

  it("trims oversized tool results before the model sees them", async () => {
    const { client, requests } = fakeClient([toolUse(["a"]), final({})]);
    await runToolLoop(client as never, "m", {
      system: "s",
      prompt: "p",
      schema: {},
      maxSteps: 3,
      callTool: okTool({ big: "x".repeat(50_000) }),
    });
    const sent = (
      requests[1].messages.at(-1)!.content as { content: string }[]
    )[0].content;
    expect(sent.length).toBeLessThan(15_000);
    expect(sent).toMatch(/truncated/);
  });

  it("keeps exactly one moving cache marker on the conversation and caches the system prompt", async () => {
    const { client, requests } = fakeClient([
      toolUse(["a"]),
      toolUse(["b"]),
      toolUse(["c"]),
      final({}),
    ]);
    await runToolLoop(client as never, "m", {
      system: "s",
      prompt: "p",
      schema: {},
      maxSteps: 6,
      callTool: okTool({}),
    });
    for (const req of requests) expect(cacheMarkers(req)).toBe(1);
    expect(JSON.stringify(requests[0].system)).toContain("ephemeral");
  });

  it("reports reasoning and tool steps, and totals token usage", async () => {
    const { client } = fakeClient([toolUse(["a"]), final({})]);
    const steps: { kind: string }[] = [];
    const r = await runToolLoop(client as never, "m", {
      system: "s",
      prompt: "p",
      schema: {},
      maxSteps: 3,
      callTool: okTool({}),
      onStep: (s) => steps.push(s),
    });
    expect(steps.map((s) => s.kind)).toEqual(["reasoning", "tool"]);
    expect(r.usage).toEqual({
      inputTokens: 300,
      outputTokens: 40,
      cacheReadTokens: 100,
      modelCalls: 2,
    });
  });
});
