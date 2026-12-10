import "server-only";

/**
 * Small in-memory fixed-window rate limiter for sensitive endpoints (sign-in,
 * sign-up, password reset, uploads). Per server instance — Supabase Auth also
 * enforces its own limits — but it blunts password guessing and email spam.
 */
const g = globalThis as unknown as {
  __tidalRate?: Map<string, { count: number; resetAt: number }>;
};
const buckets = (g.__tidalRate ??= new Map());

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): { ok: true } | { ok: false; retryAfterSeconds: number } {
  if (buckets.size > 10_000)
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (b.count >= limit)
    return {
      ok: false,
      retryAfterSeconds: Math.ceil((b.resetAt - now) / 1000),
    };
  b.count++;
  return { ok: true };
}

/** Best-effort client address for rate-limit keys (not for security decisions). */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "local"
  );
}
