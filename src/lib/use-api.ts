"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export interface ApiError {
  code: string;
  message: string;
  status: number;
}

/**
 * Minimal data hook for TIDAL API routes: loading / error / refresh,
 * request de-duplication per key, optional polling.
 */
const inflight = new Map<string, Promise<unknown>>();

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  // File uploads (FormData) must let the browser set the multipart boundary.
  const isForm =
    typeof FormData !== "undefined" && init?.body instanceof FormData;
  const res = await fetch(url, {
    ...init,
    headers: isForm
      ? init?.headers
      : { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err: ApiError = {
      code: body?.error?.code ?? "ERROR",
      message: body?.error?.message ?? `Request failed (${res.status})`,
      status: res.status,
    };
    throw err;
  }
  return body as T;
}

export function useApi<T>(
  url: string | null,
  opts: { refreshMs?: number } = {},
) {
  // Results are tagged with the URL they belong to, so "loading" is derived
  // (no synchronous state resets inside effects when the URL changes).
  const [state, setState] = useState<{
    key: string | null;
    data: T | null;
    error: ApiError | null;
  }>({ key: null, data: null, error: null });
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef(url);
  useEffect(() => {
    current.current = url;
  }, [url]);

  const fetchInto = useCallback(async (u: string, force: boolean) => {
    const key = force ? `${u}${u.includes("?") ? "&" : "?"}fresh=1` : u;
    try {
      let p = inflight.get(key) as Promise<T> | undefined;
      if (!p) {
        p = apiFetch<T>(key);
        inflight.set(key, p);
        p.then(
          () => inflight.delete(key),
          () => inflight.delete(key),
        );
      }
      const d = await p;
      if (current.current === u) setState({ key: u, data: d, error: null });
    } catch (e) {
      if (current.current === u)
        setState((s) => ({
          key: u,
          data: s.key === u ? s.data : null,
          error: e as ApiError,
        }));
    }
  }, []);

  useEffect(() => {
    if (url) void fetchInto(url, false);
  }, [url, fetchInto]);

  useEffect(() => {
    if (!url || !opts.refreshMs) return;
    const id = setInterval(() => void fetchInto(url, false), opts.refreshMs);
    return () => clearInterval(id);
  }, [url, opts.refreshMs, fetchInto]);

  const matches = url !== null && state.key === url;
  const refresh = useCallback(async () => {
    if (!url) return;
    setRefreshing(true);
    try {
      await fetchInto(url, true);
    } finally {
      setRefreshing(false);
    }
  }, [url, fetchInto]);
  const setData = useCallback(
    (d: T | null) => setState({ key: url, data: d, error: null }),
    [url],
  );

  return {
    data: matches ? state.data : null,
    error: matches ? state.error : null,
    loading: url !== null && !matches,
    refreshing,
    refresh,
    setData,
  };
}
