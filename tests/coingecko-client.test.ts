import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetCoinGeckoCache,
  cgGet,
  CoinGeckoError,
} from "@/lib/coingecko/client";

const KEY = "TEST_KEY_DO_NOT_LEAK";

function mockFetch(
  impl: (url: string, init: RequestInit) => Response | Promise<Response>,
) {
  const fn = vi.fn(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}
const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

beforeEach(() => {
  __resetCoinGeckoCache();
  process.env.COINGECKO_API_KEY = KEY;
  process.env.COINGECKO_API_PLAN = "pro";
});
afterEach(() => vi.unstubAllGlobals());

describe("CoinGecko client", () => {
  it("authenticates via header only, never the URL", async () => {
    const f = mockFetch(() => json(200, { ok: 1 }));
    const res = await cgGet("/ping", { ttl: 0 });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toContain("https://pro-api.coingecko.com/api/v3/ping");
    expect(String(url)).not.toContain(KEY);
    expect((init.headers as Record<string, string>)["x-cg-pro-api-key"]).toBe(
      KEY,
    );
    expect(res.meta.endpoint).toBe("/ping");
    expect(res.meta.retrievedAt).toMatch(/Z$/);
  });

  it("uses the demo host and header when plan=demo", async () => {
    process.env.COINGECKO_API_PLAN = "demo";
    const f = mockFetch(() => json(200, {}));
    await cgGet("/ping", { ttl: 0 });
    expect(String(f.mock.calls[0][0])).toContain(
      "https://api.coingecko.com/api/v3/",
    );
    expect(
      (f.mock.calls[0][1].headers as Record<string, string>)[
        "x-cg-demo-api-key"
      ],
    ).toBe(KEY);
  });

  it("fails with MISSING_API_KEY when unset", async () => {
    delete process.env.COINGECKO_API_KEY;
    mockFetch(() => json(200, {}));
    await expect(cgGet("/ping", { ttl: 0 })).rejects.toMatchObject({
      code: "MISSING_API_KEY",
    });
  });

  it("maps 401 to INVALID_API_KEY without leaking the key", async () => {
    mockFetch(() => json(401, { status: { error_message: "invalid key" } }));
    const err = await cgGet("/ping", { ttl: 0 }).catch((e) => e);
    expect(err).toBeInstanceOf(CoinGeckoError);
    expect(err.code).toBe("INVALID_API_KEY");
    expect(err.httpStatus).toBe(500);
    expect(err.message).not.toContain(KEY);
    expect(err.publicMessage).not.toContain(KEY);
  });

  it("retries 429 honouring Retry-After, then succeeds", async () => {
    let n = 0;
    const f = mockFetch(() =>
      n++ === 0
        ? json(
            429,
            { status: { error_message: "Throttled" } },
            { "retry-after": "0" },
          )
        : json(200, { ok: true }),
    );
    const res = await cgGet<{ ok: boolean }>("/ping", { ttl: 0 });
    expect(res.data.ok).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("gives up after retries with RATE_LIMITED", async () => {
    mockFetch(() => json(429, {}, { "retry-after": "0" }));
    await expect(cgGet("/ping", { ttl: 0, retries: 1 })).rejects.toMatchObject({
      code: "RATE_LIMITED",
      httpStatus: 429,
    });
  });

  it("maps 404 and does not retry it", async () => {
    const f = mockFetch(() => json(404, { error: "Not found" }));
    await expect(cgGet("/coins/nope", { ttl: 0 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("retries 5xx then reports UNAVAILABLE", async () => {
    const f = mockFetch(() => new Response("down", { status: 503 }));
    await expect(cgGet("/ping", { ttl: 0, retries: 1 })).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("reports NETWORK_ERROR on fetch failure", async () => {
    mockFetch(() => {
      throw new TypeError("fetch failed");
    });
    await expect(cgGet("/ping", { ttl: 0, retries: 0 })).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
  });

  it("caches responses within TTL and de-duplicates concurrent requests", async () => {
    const f = mockFetch(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return json(200, { v: 1 });
    });
    const [a, b] = await Promise.all([
      cgGet("/global", { ttl: 60 }),
      cgGet("/global", { ttl: 60 }),
    ]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(a.data).toEqual(b.data);
    const c = await cgGet("/global", { ttl: 60 });
    expect(c.meta.cached).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("detects plan/key mismatch reported as 400", async () => {
    mockFetch(() =>
      json(400, {
        status: {
          error_message:
            "If you are using Pro API key, please change your root URL from api.coingecko.com to pro-api.coingecko.com",
        },
      }),
    );
    await expect(cgGet("/ping", { ttl: 0 })).rejects.toMatchObject({
      code: "INVALID_API_KEY",
    });
  });
});
