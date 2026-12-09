import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/research", () => ({
  searchAll: vi.fn(async () => ({ coins: [], categories: [] })),
}));

import { scoreConfidence } from "@/lib/analytics/confidence";
import { detectIntent, intentToCalls } from "@/lib/agent/router";
import { extractFigures, findUnverifiedFigures } from "@/lib/agent/verify";

describe("fabrication guard", () => {
  it("extracts figures with suffixes and signs", () => {
    const f = extractFigures(
      "OI is $38.2B, up 6.5% while funding is -0.012% and price $49,848.",
    );
    expect(f.map((x) => x.value)).toEqual([38.2e9, 6.5, -0.012, 49848]);
  });

  it("accepts figures present in tool data (with display rounding)", () => {
    const data = [
      {
        open_interest: 38_249_000_000,
        oi_change: 6.4921,
        funding: -0.0121,
        price: 49848.12,
      },
    ];
    expect(
      findUnverifiedFigures(
        "Open interest is $38.2B (+6.5%), funding -0.012%, BTC at $49,848.",
        data,
      ),
    ).toEqual([]);
  });

  it("flags figures that do not appear in tool data", () => {
    const data = [{ open_interest: 38_249_000_000 }];
    expect(
      findUnverifiedFigures(
        "Open interest is $38.2B and liquidations total $1.4B.",
        data,
      ),
    ).toEqual(["$1.4B"]);
  });

  it("ignores trivial small integers", () => {
    expect(
      findUnverifiedFigures("Here are 3 things to watch over 24 hours.", [{}]),
    ).toEqual([]);
  });
});

describe("deterministic intent router", () => {
  it("routes a Solana address to a token report", async () => {
    const i = await detectIntent(
      "Is DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 risky?",
    );
    expect(i).toEqual({
      kind: "token",
      network: "solana",
      address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    });
  });

  it("routes funding questions about a named coin to the derivatives tool", async () => {
    const i = await detectIntent(
      "What is happening with SOL funding and open interest?",
    );
    expect(i).toEqual({ kind: "derivatives_asset", coin: "solana" });
    expect(intentToCalls(i)[0].name).toBe("get_derivatives_asset");
  });

  it("routes comparisons", async () => {
    expect(await detectIntent("Compare BTC vs ETH vs SOL")).toEqual({
      kind: "compare",
      coins: ["bitcoin", "ethereum", "solana"],
    });
  });

  it("falls back to the market overview", async () => {
    const i = await detectIntent("How is the market today?");
    expect(i.kind).toBe("market");
  });
});

describe("confidence penalties", () => {
  it("lowers confidence and records the data-quality reason", () => {
    const base = scoreConfidence({
      completeness: 1,
      sources: 5,
      agreement: 1,
      freshnessMinutes: 5,
      margin: 3,
    });
    const pen = scoreConfidence({
      completeness: 1,
      sources: 5,
      agreement: 1,
      freshnessMinutes: 5,
      margin: 3,
      penalties: [{ reason: "OI exceeds market cap", factor: 0.6 }],
    });
    expect(pen.score).toBeLessThan(base.score);
    expect(pen.level).not.toBe("high");
    expect(pen.reasons.at(-1)).toMatch(/Data-quality caveat/);
  });
});
