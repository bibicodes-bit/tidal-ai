import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processAvatar } from "@/lib/avatars";
import { safeNextPath } from "@/lib/hard-navigate";
import { passwordProblem } from "@/lib/password-rules";
import { rateLimit } from "@/lib/rate-limit";
import { normaliseUsername, usernameProblem } from "@/lib/username";

describe("username rules", () => {
  it("accepts valid names and normalises case", () => {
    expect(usernameProblem("Bibi_01")).toBeNull();
    expect(normaliseUsername("  Bibi_01 ")).toBe("bibi_01");
  });
  it("rejects bad formats and reserved names", () => {
    expect(usernameProblem("ab")).toMatch(/at least 3/);
    expect(usernameProblem("a".repeat(21))).toMatch(/at most 20/);
    expect(usernameProblem("1abc")).toMatch(/Start with a letter/);
    expect(usernameProblem("bad-name")).toMatch(
      /letters, numbers and underscores/,
    );
    expect(usernameProblem("bad name")).toMatch(/letters, numbers/);
    expect(usernameProblem("Admin")).toMatch(/reserved/);
    expect(usernameProblem("TIDAL")).toMatch(/reserved/);
  });
});

describe("password rules", () => {
  it("requires length and a mix of letters and other characters", () => {
    expect(passwordProblem("short1")).toMatch(/at least 8/);
    expect(passwordProblem("onlyletters")).toMatch(/Mix letters/);
    expect(passwordProblem("12345678")).toMatch(/Mix letters/);
    expect(passwordProblem("correct horse 9")).toBeNull();
    expect(passwordProblem("a1" + "x".repeat(80))).toMatch(/at most 72/);
  });
});

describe("safeNextPath (post-login redirect)", () => {
  it("allows same-site paths only", () => {
    expect(safeNextPath("/watchlist?x=1")).toBe("/watchlist?x=1");
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "",
      null,
    ])
      expect(safeNextPath(bad)).toBe("/");
  });
});

describe("rateLimit", () => {
  it("blocks after the limit and resets after the window", () => {
    const k = `test:${Math.random()}`;
    expect(rateLimit(k, 2, 1000, 0).ok).toBe(true);
    expect(rateLimit(k, 2, 1000, 10).ok).toBe(true);
    const blocked = rateLimit(k, 2, 1000, 20);
    expect(blocked.ok).toBe(false);
    expect(rateLimit(k, 2, 1000, 1001).ok).toBe(true);
  });
});

describe("processAvatar", () => {
  it("re-encodes to a 256x256 WebP and strips metadata such as GPS", async () => {
    const photo = await sharp({
      create: { width: 800, height: 500, channels: 3, background: "#3366cc" },
    })
      .jpeg()
      .withExif({
        IFD0: { Artist: "secret person" },
        IFD3: { GPSLatitudeRef: "N" },
      })
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const out = await processAvatar(photo);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([256, 256]);
    expect(meta.exif).toBeUndefined();
    expect(out.includes(Buffer.from("secret person"))).toBe(false);
  });
  it("rejects non-images and oversized uploads", async () => {
    await expect(processAvatar(Buffer.from("not an image"))).rejects.toThrow(
      /readable image/,
    );
    await expect(
      processAvatar(Buffer.alloc(5 * 1024 * 1024 + 1)),
    ).rejects.toThrow(/5 MB/);
  });
});
