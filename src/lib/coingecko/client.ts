import "server-only";

/**
 * Server-side CoinGecko API client for TIDAL.
 *
 * SECURITY
 * - The API key is read from process.env.COINGECKO_API_KEY at request time.
 *   It is never hardcoded, logged, or included in error messages.
 * - The key is sent only in a request header, never in the URL.
 * - `import "server-only"` makes the Next.js build fail if this module is
 *   ever imported into client (browser) code.
 *
 * FEATURES
 * - In-memory TTL cache + in-flight request de-duplication.
 * - Retries with backoff for 429 (honours Retry-After) and 5xx / network errors.
 * - Typed errors (CoinGeckoError) with a safe client-facing HTTP status.
 * - Every successful response carries provenance metadata (endpoint, params,
 *   retrieval timestamp) so downstream metrics stay traceable.
 */

export type CoinGeckoErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_API_KEY"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "BAD_REQUEST"
  | "UNAVAILABLE"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "UNKNOWN";

export class CoinGeckoError extends Error {
  readonly code: CoinGeckoErrorCode;
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  readonly endpoint: string;

  constructor(
    code: CoinGeckoErrorCode,
    message: string,
    endpoint: string,
    opts: { status?: number; retryAfterSeconds?: number; cause?: unknown } = {},
  ) {
    super(
      message,
      opts.cause !== undefined ? { cause: opts.cause } : undefined,
    );
    this.name = "CoinGeckoError";
    this.code = code;
    this.endpoint = endpoint;
    this.status = opts.status;
    this.retryAfterSeconds = opts.retryAfterSeconds;
  }

  /** Safe HTTP status to return from TIDAL's own API routes. */
  get httpStatus(): number {
    switch (this.code) {
      case "RATE_LIMITED":
        return 429;
      case "NOT_FOUND":
        return 404;
      case "BAD_REQUEST":
        return 400;
      case "TIMEOUT":
        return 504;
      case "MISSING_API_KEY":
      case "INVALID_API_KEY":
      case "FORBIDDEN":
        return 500; // our server's configuration problem, not the caller's
      default:
        return 502;
    }
  }

  /** Message safe to show users (never contains the key). */
  get publicMessage(): string {
    switch (this.code) {
      case "MISSING_API_KEY":
      case "INVALID_API_KEY":
        return "Market data is unavailable: the server's CoinGecko API key is missing or invalid.";
      case "FORBIDDEN":
        return "This data requires a CoinGecko plan feature that is not available.";
      case "RATE_LIMITED":
        return "CoinGecko rate limit reached. Please retry shortly.";
      case "NOT_FOUND":
        return "The requested asset, token or pool was not found on CoinGecko.";
      case "TIMEOUT":
      case "NETWORK_ERROR":
      case "UNAVAILABLE":
        return "CoinGecko is temporarily unreachable. Please retry shortly.";
      default:
        return "Market data could not be retrieved.";
    }
  }
}

type Plan = "demo" | "pro";
const BASE_URLS: Record<Plan, string> = {
  demo: "https://api.coingecko.com/api/v3",
  pro: "https://pro-api.coingecko.com/api/v3",
};
const KEY_HEADERS: Record<Plan, string> = {
  demo: "x-cg-demo-api-key",
  pro: "x-cg-pro-api-key",
};

export function getPlan(): Plan {
  return process.env.COINGECKO_API_PLAN?.trim().toLowerCase() === "pro"
    ? "pro"
    : "demo";
}

export function isCoinGeckoConfigured(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY?.trim());
}

function getApiKey(endpoint: string): string {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  if (!apiKey) {
    throw new CoinGeckoError(
      "MISSING_API_KEY",
      "COINGECKO_API_KEY is not set. Add it to .env.local (see .env.example).",
      endpoint,
    );
  }
  return apiKey;
}

export type QueryValue =
  string | number | boolean | undefined | null | Array<string | number>;
export type QueryParams = Record<string, QueryValue>;

export interface RequestOptions {
  params?: QueryParams;
  /** Cache TTL in seconds. 0 disables caching. Default 60. */
  ttl?: number;
  timeoutMs?: number;
  /** Retries for 429 / 5xx / network errors. Default 2. */
  retries?: number;
}

/** Provenance attached to every response. */
export interface ResponseMeta {
  endpoint: string;
  params: Record<string, string>;
  retrievedAt: string;
  cached: boolean;
}

export interface CGResponse<T> {
  data: T;
  meta: ResponseMeta;
}

function normaliseParams(params?: QueryParams): Record<string, string> {
  const out: Record<string, string> = {};
  if (!params) return out;
  for (const key of Object.keys(params).sort()) {
    const value = params[key];
    if (value === undefined || value === null || value === "") continue;
    out[key] = Array.isArray(value) ? value.join(",") : String(value);
  }
  return out;
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return "";
    try {
      const body = JSON.parse(text);
      const msg =
        body?.status?.error_message ??
        body?.error?.status?.error_message ??
        (typeof body?.error === "string" ? body.error : undefined) ??
        body?.errors?.[0]?.title;
      if (typeof msg === "string") return msg.slice(0, 300);
    } catch {
      /* not JSON */
    }
    return text.slice(0, 200);
  } catch {
    return "";
  }
}

function parseRetryAfter(res: Response): number | undefined {
  const raw = res.headers.get("retry-after");
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds;
  const date = Date.parse(raw);
  if (!Number.isNaN(date))
    return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  return undefined;
}

const DEFAULT_TIMEOUT_MS = 15_000;

async function fetchOnce<T>(
  endpoint: string,
  query: Record<string, string>,
  timeoutMs: number,
): Promise<T> {
  const plan = getPlan();
  const apiKey = getApiKey(endpoint);
  const url = new URL(
    BASE_URLS[plan] + (endpoint.startsWith("/") ? endpoint : `/${endpoint}`),
  );
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json", [KEY_HEADERS[plan]]: apiKey },
      signal: timeoutSignal,
      cache: "no-store", // TIDAL manages its own cache below
    });
  } catch (err) {
    if (timeoutSignal.aborted) {
      throw new CoinGeckoError(
        "TIMEOUT",
        "CoinGecko request timed out.",
        endpoint,
        { cause: err },
      );
    }
    throw new CoinGeckoError(
      "NETWORK_ERROR",
      "Could not reach CoinGecko.",
      endpoint,
      { cause: err },
    );
  }

  if (!res.ok) {
    const detail = await readErrorDetail(res);
    const suffix = detail ? ` (${detail})` : "";
    const status = res.status;
    if (status === 401)
      throw new CoinGeckoError(
        "INVALID_API_KEY",
        `CoinGecko rejected the API key${suffix}.`,
        endpoint,
        { status },
      );
    if (status === 403)
      throw new CoinGeckoError(
        "FORBIDDEN",
        `Endpoint not available on this plan${suffix}.`,
        endpoint,
        { status },
      );
    if (status === 429)
      throw new CoinGeckoError(
        "RATE_LIMITED",
        `Rate limit exceeded${suffix}.`,
        endpoint,
        {
          status,
          retryAfterSeconds: parseRetryAfter(res),
        },
      );
    if (status === 404)
      throw new CoinGeckoError("NOT_FOUND", `Not found${suffix}.`, endpoint, {
        status,
      });
    if (status === 400 && /pro[- ]api|demo api key|root url/i.test(detail))
      throw new CoinGeckoError(
        "INVALID_API_KEY",
        `API key does not match plan "${plan}"${suffix}. Set COINGECKO_API_PLAN in .env.local.`,
        endpoint,
        { status },
      );
    if (status === 400 || status === 422)
      throw new CoinGeckoError(
        "BAD_REQUEST",
        `Invalid request${suffix}.`,
        endpoint,
        { status },
      );
    if (status >= 500)
      throw new CoinGeckoError(
        "UNAVAILABLE",
        `CoinGecko unavailable (HTTP ${status}).`,
        endpoint,
        { status },
      );
    throw new CoinGeckoError(
      "UNKNOWN",
      `CoinGecko returned HTTP ${status}${suffix}.`,
      endpoint,
      { status },
    );
  }

  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new CoinGeckoError(
      "INVALID_RESPONSE",
      "CoinGecko returned a non-JSON response.",
      endpoint,
      {
        status: res.status,
        cause: err,
      },
    );
  }
}

function isRetryable(err: unknown): err is CoinGeckoError {
  return (
    err instanceof CoinGeckoError &&
    ["RATE_LIMITED", "UNAVAILABLE", "NETWORK_ERROR", "TIMEOUT"].includes(
      err.code,
    )
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Concurrency limiter: protects the per-minute rate limit when many modules fan out at once.
const MAX_CONCURRENCY = Number(process.env.COINGECKO_MAX_CONCURRENCY ?? 8);
let active = 0;
const queue: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENCY) await new Promise<void>((r) => queue.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    queue.shift()?.();
  }
}

// ---------------------------------------------------------------------------
// Cache + de-duplication (per server process)
// ---------------------------------------------------------------------------
interface CacheEntry {
  expires: number;
  value: CGResponse<unknown>;
}
const globalStore = globalThis as unknown as {
  __tidalCgCache?: Map<string, CacheEntry>;
  __tidalCgInflight?: Map<string, Promise<CGResponse<unknown>>>;
  __tidalCgStats?: {
    requests: number;
    cacheHits: number;
    errors: number;
    lastError?: string;
  };
};
const cache = (globalStore.__tidalCgCache ??= new Map());
const inflight = (globalStore.__tidalCgInflight ??= new Map());
const stats = (globalStore.__tidalCgStats ??= {
  requests: 0,
  cacheHits: 0,
  errors: 0,
});

const MAX_CACHE_ENTRIES = 2000;

export function getClientStats() {
  return { ...stats, cacheSize: cache.size, inflight: inflight.size };
}

/** For tests only. */
export function __resetCoinGeckoCache() {
  cache.clear();
  inflight.clear();
}

/**
 * Authenticated GET request to the CoinGecko API, with caching, de-duplication
 * and retries. Returns the data plus provenance metadata.
 */
export async function cgGet<T = unknown>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<CGResponse<T>> {
  const path = endpoint.split("?")[0];
  const params = normaliseParams(options.params);
  const ttl = options.ttl ?? 60;
  const key = `${getPlan()}|${path}?${new URLSearchParams(params).toString()}`;

  if (ttl > 0) {
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) {
      stats.cacheHits++;
      return {
        data: hit.value.data as T,
        meta: { ...hit.value.meta, cached: true },
      };
    }
  }

  const existing = inflight.get(key);
  if (existing) return existing as Promise<CGResponse<T>>;

  const run = (async () => {
    const retries = options.retries ?? 3;
    let attempt = 0;
    for (;;) {
      try {
        stats.requests++;
        const data = await withSlot(() =>
          fetchOnce<T>(path, params, options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
        );
        const value: CGResponse<T> = {
          data,
          meta: {
            endpoint: path,
            params,
            retrievedAt: new Date().toISOString(),
            cached: false,
          },
        };
        if (ttl > 0) {
          if (cache.size >= MAX_CACHE_ENTRIES) {
            const oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          cache.set(key, { expires: Date.now() + ttl * 1000, value });
        }
        return value;
      } catch (err) {
        if (attempt < retries && isRetryable(err)) {
          const base =
            err.code === "RATE_LIMITED" && err.retryAfterSeconds !== undefined
              ? Math.min(err.retryAfterSeconds, 10) * 1000
              : 600 * 2 ** attempt; // 0.6s, 1.2s, 2.4s
          await sleep(base + Math.random() * 250);
          attempt++;
          continue;
        }
        stats.errors++;
        stats.lastError =
          err instanceof CoinGeckoError
            ? `${err.code} ${path}`
            : `ERROR ${path}`;
        throw err;
      }
    }
  })();

  inflight.set(key, run as Promise<CGResponse<unknown>>);
  try {
    return await run;
  } finally {
    inflight.delete(key);
  }
}

/** Like cgGet, but resolves to null instead of throwing for optional data. */
export async function cgTry<T = unknown>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<{ result: CGResponse<T> | null; error: CoinGeckoError | null }> {
  try {
    return { result: await cgGet<T>(endpoint, options), error: null };
  } catch (err) {
    if (err instanceof CoinGeckoError) return { result: null, error: err };
    throw err;
  }
}

/** Fetch several pages (page=1..maxPages) and concatenate array results. */
export async function cgGetPages<T>(
  endpoint: string,
  options: RequestOptions & { maxPages: number; pick?: (d: unknown) => T[] },
): Promise<CGResponse<T[]>> {
  const pick = options.pick ?? ((d: unknown) => d as T[]);
  const all: T[] = [];
  let meta: ResponseMeta | null = null;
  for (let page = 1; page <= options.maxPages; page++) {
    const res = await cgGet<unknown>(endpoint, {
      ...options,
      params: { ...options.params, page },
    });
    meta ??= res.meta;
    const items = pick(res.data) ?? [];
    all.push(...items);
    if (items.length === 0) break;
  }
  return { data: all, meta: meta! };
}
