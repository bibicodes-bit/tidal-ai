import { Waves } from "lucide-react";
import { cn } from "@/components/ui/cn";

const LEAD = ["feel", "the", "current,"];
const TAIL = ["navigate", "the", "tides"];

/** Logo, tagline (revealed word by word) and a one-line description. */
export function TidalBrand({ compact = false }: { compact?: boolean }) {
  /** n = word position in the whole tagline, for the staggered reveal. */
  const word = (w: string, n: number, accent: boolean) => (
    <span
      key={n}
      className={cn("tidal-rise inline-block", accent && "tidal-text-sheen")}
      style={{ animationDelay: `${0.15 + n * 0.08}s` }}
    >
      {w}
      {" "}
    </span>
  );
  return (
    <div
      className={cn(
        "max-w-lg [text-shadow:0_0_18px_var(--t-text-halo),0_0_2px_var(--t-text-halo)]",
        compact && "text-center lg:text-left",
      )}
    >
      <div
        className={cn(
          "tidal-rise flex items-center gap-2.5",
          compact && "justify-center lg:justify-start",
        )}
      >
        <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-highlight to-accent text-on-highlight shadow-lg shadow-highlight/25">
          <Waves className="size-5" />
        </span>
        <span className="text-lg font-semibold tracking-[0.24em]">TIDAL</span>
      </div>
      <h1 className="mt-7 text-4xl/[1.1] font-semibold tracking-tight sm:text-5xl/[1.08] lg:text-6xl/[1.05]">
        <span className="block">{LEAD.map((w, n) => word(w, n, false))}</span>
        <span className="block">
          {TAIL.map((w, n) => word(w, LEAD.length + n, true))}
        </span>
      </h1>
      <p
        className={cn(
          "tidal-rise mt-5 max-w-md text-base font-medium leading-relaxed text-fg/85",
          compact && "mx-auto hidden sm:block lg:mx-0",
        )}
        style={{ animationDelay: "0.75s" }}
      >
        An autonomous AI agent for crypto markets. It monitors funding, open
        interest, liquidity and onchain flows, investigates what stands out, and
        explains it in plain language, with every figure traced to its source.
      </p>
    </div>
  );
}
