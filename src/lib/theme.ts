"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEME_STORAGE_KEY } from "./theme-script";

import type { ThemePref } from "./theme-script";
export type { ThemePref };
export type ResolvedTheme = "dark" | "light";

const listeners = new Set<() => void>();
const MQ = "(prefers-color-scheme: light)";

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" || v === "system" ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function resolve(p: ThemePref): ResolvedTheme {
  return p === "system"
    ? window.matchMedia(MQ).matches
      ? "light"
      : "dark"
    : p;
}

function apply() {
  const r = resolve(readPref());
  const el = document.documentElement;
  el.dataset.theme = r;
  el.style.colorScheme = r;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia(MQ);
  const onSystem = () => {
    if (readPref() === "system") apply();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) apply();
  };
  mq.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

export function setThemePref(p: ThemePref) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, p);
  } catch {
    /* storage unavailable: still apply for this page view */
  }
  apply();
}

/** Current theme preference and the theme actually shown. */
export function useTheme() {
  const pref = useSyncExternalStore(subscribe, readPref, () => DEFAULT_THEME);
  const resolved = useSyncExternalStore(
    subscribe,
    () =>
      (document.documentElement.dataset.theme === "light"
        ? "light"
        : "dark") as ResolvedTheme,
    () => "dark" as ResolvedTheme,
  );
  return { pref, resolved, setPref: setThemePref };
}
