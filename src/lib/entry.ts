"use client";
import { useSyncExternalStore } from "react";
import { ENTRY_STORAGE_KEY } from "./theme-script";

/**
 * Remembers, per device, that a visitor has passed the welcome screen —
 * as a guest or by signing in — so it only appears on a first visit (and
 * again after signing out).
 */
export type Entry = "guest" | "member";

const listeners = new Set<() => void>();

function read(): Entry | null {
  try {
    const v = localStorage.getItem(ENTRY_STORAGE_KEY);
    return v === "guest" || v === "member" ? v : null;
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === ENTRY_STORAGE_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function setEntry(v: Entry) {
  try {
    localStorage.setItem(ENTRY_STORAGE_KEY, v);
  } catch {
    /* storage unavailable: the gate will simply show again next visit */
  }
  listeners.forEach((l) => l());
}

export function clearEntry() {
  try {
    localStorage.removeItem(ENTRY_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

/** "unknown" during server rendering and hydration. */
export function useEntry(): Entry | null | "unknown" {
  return useSyncExternalStore(subscribe, read, () => "unknown" as const);
}
