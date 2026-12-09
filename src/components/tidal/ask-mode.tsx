"use client";
import { Calculator, Columns2, Sparkles } from "lucide-react";
import { cn } from "@/components/ui/cn";
import type { AskMode } from "@/lib/agent/types";

export const ASK_MODE_COPY: Record<
  AskMode,
  { label: string; icon: typeof Sparkles; description: string }
> = {
  deterministic: {
    label: "Deterministic",
    icon: Calculator,
    description:
      "Numbers only. TIDAL's rule-based router picks the data and a template states the results. No AI is used.",
  },
  ai: {
    label: "AI",
    icon: Sparkles,
    description:
      "An AI model chooses the data and explains it in plain language. Every figure is checked against the retrieved data.",
  },
  both: {
    label: "Both",
    icon: Columns2,
    description:
      "Runs both side by side so you can compare the AI explanation with the numbers-only answer.",
  },
};

/** Segmented control for the Ask TIDAL answer mode. */
export function AskModeSelector({
  value,
  onChange,
  aiAvailable,
  size = "md",
}: {
  value: AskMode;
  onChange: (m: AskMode) => void;
  /** When false, AI and Both still work but fall back to deterministic. */
  aiAvailable: boolean;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Answer mode"
      className="inline-flex rounded-xl border border-border bg-surface-2 p-1"
    >
      {(Object.keys(ASK_MODE_COPY) as AskMode[]).map((m) => {
        const { label, icon: Icon, description } = ASK_MODE_COPY[m];
        const needsAi = m !== "deterministic" && !aiAvailable;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={value === m}
            aria-label={
              needsAi
                ? `${label} (AI not configured; uses deterministic answers for now)`
                : label
            }
            onClick={() => onChange(m)}
            title={
              needsAi
                ? `${description} AI is not configured yet, so this currently falls back to deterministic answers.`
                : description
            }
            className={cn(
              "flex items-center gap-1.5 rounded-lg transition-colors",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
              value === m
                ? "bg-surface text-fg shadow-sm"
                : "text-muted hover:text-fg",
            )}
          >
            <Icon className="size-3.5" />
            {label}
            {needsAi ? (
              <span className="size-1.5 rounded-full bg-warn" aria-hidden />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
