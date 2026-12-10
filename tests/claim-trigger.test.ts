import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Store } from "@/lib/store/types";

// Point the file store at a throwaway file before it is imported.
const dir = mkdtempSync(path.join(tmpdir(), "tidal-claim-"));
process.env.TIDAL_DATA_FILE = path.join(dir, "db.json");

let store: Store;

beforeAll(async () => {
  store = (await import("@/lib/store/file")).fileStore;
});
afterAll(() => {
  delete process.env.TIDAL_DATA_FILE;
  rmSync(dir, { recursive: true, force: true });
});

async function newRule(cooldownMinutes = 60) {
  return store.saveRule({
    owner: "anon:test",
    name: "BTC test",
    kind: "coin",
    ref: "bitcoin",
    network: null,
    label: "Bitcoin",
    metric: "price_above",
    op: "gt",
    threshold: 1000,
    enabled: true,
    cooldownMinutes,
  });
}

describe("claimTrigger (file store)", () => {
  it("lets exactly one of several simultaneous runs claim a trigger", async () => {
    const rule = await newRule();
    const now = new Date().toISOString();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => store.claimTrigger(rule.id, now, 60)),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("refuses within the cooldown and allows after it", async () => {
    const rule = await newRule(60);
    const t0 = Date.parse("2026-12-10T00:00:00.000Z");
    const at = (min: number) => new Date(t0 + min * 60_000).toISOString();
    expect(await store.claimTrigger(rule.id, at(0), 60)).toBe(true);
    expect(await store.claimTrigger(rule.id, at(59), 60)).toBe(false);
    expect(await store.claimTrigger(rule.id, at(60), 60)).toBe(true);
  });

  it("returns false for an unknown rule", async () => {
    expect(
      await store.claimTrigger("missing", new Date().toISOString(), 60),
    ).toBe(false);
  });
});
