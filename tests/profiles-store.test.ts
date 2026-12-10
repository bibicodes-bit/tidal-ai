import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { UsernameTakenError, type Store } from "@/lib/store/types";

// Only type/class imports above: the file store itself is loaded after
// TIDAL_DATA_FILE points at a throwaway file.
const dir = mkdtempSync(path.join(tmpdir(), "tidal-acct-"));
let store: Store;
beforeAll(async () => {
  process.env.TIDAL_DATA_FILE = path.join(dir, "db.json");
  store = (await import("@/lib/store/file")).fileStore;
});
afterAll(() => {
  delete process.env.TIDAL_DATA_FILE;
  rmSync(dir, { recursive: true, force: true });
});

describe("profiles (file store)", () => {
  it("enforces unique usernames, even for simultaneous claims", async () => {
    const results = await Promise.allSettled([
      store.saveProfile("user:a", { username: "sameName".toLowerCase() }),
      store.saveProfile("user:b", { username: "samename" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find(
      (r) => r.status === "rejected",
    ) as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(UsernameTakenError);
    expect(await store.isUsernameTaken("samename", "user:c")).toBe(true);
  });

  it("requires a username to create a profile and keeps it on partial updates", async () => {
    await expect(
      store.saveProfile("user:c", { displayName: "C" }),
    ).rejects.toThrow(/username is required/);
    await store.saveProfile("user:c", { username: "carol" });
    const p = await store.saveProfile("user:c", { displayName: "Carol" });
    expect(p.username).toBe("carol");
    expect(p.displayName).toBe("Carol");
  });

  it("moves a guest's data to the signed-in owner", async () => {
    await store.addWatchItem({
      owner: "anon:g",
      kind: "coin",
      ref: "bitcoin",
      network: null,
      label: "Bitcoin",
    });
    await store.savePrefs("anon:g", { defaultNetwork: "base" });
    await store.reassignOwner("anon:g", "user:c");
    expect(await store.listWatchlist("anon:g")).toHaveLength(0);
    expect((await store.listWatchlist("user:c")).map((w) => w.ref)).toEqual([
      "bitcoin",
    ]);
    expect((await store.getPrefs("user:c")).defaultNetwork).toBe("base");
  });
});
