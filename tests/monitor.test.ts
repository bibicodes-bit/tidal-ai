import { describe, expect, it } from "vitest";
import {
  alertSeverity,
  describeAlert,
  snapshotKey,
} from "@/lib/services/monitor";

describe("monitor rule keys", () => {
  it("defaults onchain kinds to solana and matches regardless of stored network", () => {
    expect(snapshotKey({ kind: "token", ref: "Abc", network: null })).toBe(
      snapshotKey({ kind: "token", ref: "Abc", network: "solana" }),
    );
  });
  it("treats EVM addresses case-insensitively but keeps Solana case", () => {
    expect(snapshotKey({ kind: "pool", ref: "0xABCdef", network: "eth" })).toBe(
      snapshotKey({ kind: "pool", ref: "0xabcdef", network: "eth" }),
    );
    expect(
      snapshotKey({ kind: "pool", ref: "AbC", network: "solana" }),
    ).not.toBe(snapshotKey({ kind: "pool", ref: "abc", network: "solana" }));
  });
  it("ignores network for coins and underlyings", () => {
    expect(snapshotKey({ kind: "coin", ref: "bitcoin", network: "eth" })).toBe(
      "coin||bitcoin",
    );
  });
});

describe("alert text", () => {
  it("describes price thresholds without repeating words", () => {
    const t = describeAlert("price_above", "gt", 49735, 1000, false);
    expect(t.title).toBe("Price rose above $1,000");
    expect(t.message).toContain("$49,735");
    expect(t.title).not.toMatch(/above above/);
  });
  it("describes absolute moves with ±", () => {
    const t = describeAlert("oi_change_24h", "abs_gt", -3, 0.1, false);
    expect(t.title).toBe("Open interest change 24h moved more than ±0.1%");
    expect(t.message).toContain("-3%");
    expect(t.message).not.toContain("abs_gt");
  });
  it("notes when a change is relative to the previous check", () => {
    expect(
      describeAlert("pool_reserve_change", "lt", -12, -10, true).message,
    ).toContain("previous check");
  });
});

describe("alert severity", () => {
  it("scales with distance past the threshold, not raw magnitude", () => {
    expect(alertSeverity("$", "gt", 49735, 49000)).toBe("low");
    expect(alertSeverity("$", "gt", 52000, 49000)).toBe("medium");
    expect(alertSeverity("$", "gt", 60000, 49000)).toBe("high");
    expect(alertSeverity("%", "abs_gt", 11, 10)).toBe("low");
    expect(alertSeverity("%", "abs_gt", 25, 10)).toBe("high");
  });
});
