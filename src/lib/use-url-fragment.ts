"use client";
import { useMemo, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/**
 * The URL fragment (`#a=1&b=2`) as search params. Supabase puts tokens and
 * link errors there for email links. `null` during server rendering and
 * hydration, so pages render a neutral state first without a mismatch.
 * Fragments are never sent to servers or in Referer headers.
 */
export function useUrlFragment(): URLSearchParams | null {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => null,
  );
  return useMemo(
    () => (hash === null ? null : new URLSearchParams(hash.slice(1))),
    [hash],
  );
}
