import "server-only";
import { connection, NextResponse } from "next/server";
import { ZodError } from "zod";
import { CoinGeckoError } from "./coingecko/client";

/**
 * Wrap a route handler: marks the route dynamic (never prerendered, so
 * market data is always fetched at request time), converts errors to safe
 * JSON responses, and never includes secrets in error output.
 */
export async function handle<T>(
  fn: () => Promise<T>,
  init?: { status?: number; headers?: Record<string, string> },
) {
  await connection();
  try {
    const data = await fn();
    if (data instanceof Response) return data;
    return NextResponse.json(data, {
      status: init?.status ?? 200,
      headers: { "cache-control": "no-store", ...(init?.headers ?? {}) },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function errorResponse(e: unknown) {
  if (e instanceof CoinGeckoError) {
    return NextResponse.json(
      {
        error: {
          code: e.code,
          message: e.publicMessage,
          retryAfterSeconds: e.retryAfterSeconds ?? null,
        },
      },
      {
        status: e.httpStatus,
        headers: e.retryAfterSeconds
          ? { "retry-after": String(e.retryAfterSeconds) }
          : undefined,
      },
    );
  }
  if (e instanceof HttpError)
    return NextResponse.json(
      { error: { code: e.code, message: e.message } },
      { status: e.status },
    );
  if (e instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "BAD_REQUEST",
          message: e.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        },
      },
      { status: 400 },
    );
  }
  console.error(
    "[tidal] unhandled API error:",
    e instanceof Error ? e.message : e,
  );
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL",
        message: "Something went wrong while processing this request.",
      },
    },
    { status: 500 },
  );
}

export function num(v: string | null): number | undefined {
  if (v === null || v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}
