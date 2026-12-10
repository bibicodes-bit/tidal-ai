import { describe, expect, it } from "vitest";
import { isAdminOwner, parseAdminWallets } from "@/lib/admin-policy";

const W = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";

describe("admin policy", () => {
  it("parses comma/space separated wallet lists", () => {
    expect([...parseAdminWallets(` ${W}, abc  def`)]).toEqual([
      W,
      "abc",
      "def",
    ]);
    expect(parseAdminWallets(undefined).size).toBe(0);
  });

  it("treats everyone as admin in local development", () => {
    expect(isAdminOwner(null, { dev: true, wallets: new Set() })).toBe(true);
  });

  it("in production only verified wallet sessions on the list are admins", () => {
    const wallets = new Set([W]);
    expect(isAdminOwner(`wallet:${W}`, { dev: false, wallets })).toBe(true);
    expect(isAdminOwner("wallet:SomeoneElse", { dev: false, wallets })).toBe(
      false,
    );
    expect(isAdminOwner(`anon:${W}`, { dev: false, wallets })).toBe(false);
    expect(isAdminOwner(null, { dev: false, wallets })).toBe(false);
    expect(
      isAdminOwner(`wallet:${W}`, { dev: false, wallets: new Set() }),
    ).toBe(false);
  });
});
