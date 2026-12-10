import { describe, expect, it } from "vitest";
import { networkSegment } from "@/lib/coingecko/endpoints";

describe("networkSegment", () => {
  it("accepts real network ids", () => {
    for (const n of ["solana", "eth", "base", "bsc", "arbitrum", "polygon_pos"])
      expect(networkSegment(n)).toBe(n);
  });

  it("rejects values that could change the request path or query", () => {
    for (const n of [
      "",
      "solana/../../key",
      "../key",
      "eth?x=1",
      "eth#a",
      "Solana",
      "eth%2F..",
      " eth",
      "a".repeat(41),
    ])
      expect(() => networkSegment(n), n).toThrow(/Invalid network/);
  });
});
