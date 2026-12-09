"use client";
import { createContext, useContext } from "react";
import { useApi } from "@/lib/use-api";

export interface ClientPrefs {
  experience: "beginner" | "intermediate" | "advanced";
  showExplanations: boolean;
  defaultNetwork: string;
  onboarded: boolean;
  askMode: "deterministic" | "ai" | "both";
}

const DEFAULTS: ClientPrefs = {
  experience: "beginner",
  showExplanations: true,
  defaultNetwork: "solana",
  onboarded: false,
  askMode: "ai",
};
const Ctx = createContext<{
  prefs: ClientPrefs;
  loaded: boolean;
  setPrefs: (p: ClientPrefs) => void;
}>({ prefs: DEFAULTS, loaded: false, setPrefs: () => undefined });

/** Loads the user's preferences once and shares them (explanation tooltips, default network, …). */
export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const { data, setData } = useApi<{ prefs: ClientPrefs }>("/api/prefs");
  return (
    <Ctx.Provider
      value={{
        prefs: data?.prefs ?? DEFAULTS,
        loaded: Boolean(data),
        setPrefs: (p) => setData({ prefs: p }),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function usePrefs() {
  return useContext(Ctx);
}
