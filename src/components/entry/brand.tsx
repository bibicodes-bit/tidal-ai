import {
  Activity,
  Droplets,
  LineChart,
  MessageSquareText,
  Rocket,
  Waves,
} from "lucide-react";
import { cn } from "@/components/ui/cn";

const TAGLINE_LEAD = ["feel", "the", "current,"];
const TAGLINE_TAIL = ["navigate", "the", "tides"];

const FEATURES = [
  { icon: LineChart, label: "Perps & funding" },
  { icon: Rocket, label: "Memecoin radar" },
  { icon: Droplets, label: "Liquidity depth" },
  { icon: MessageSquareText, label: "Ask TIDAL" },
];

/** Logo, tagline (revealed word by word) and what TIDAL does. */
export function TidalBrand({ compact = false }: { compact?: boolean }) {
  /** n = position in the whole tagline, for the word-by-word reveal. */
  const word = (w: string, n: number, sheen: boolean) => (
    <span
      key={n}
      className={cn("tidal-rise inline-block", sheen && "tidal-text-sheen")}
      style={{ animationDelay: `${0.2 + n * 0.09}s` }}
    >
      {w}
      {" "}
    </span>
  );
  return (
    <div className={cn("max-w-xl", compact && "text-center lg:text-left")}>
      <div
        className={cn(
          "tidal-rise flex items-center gap-3",
          compact && "justify-center lg:justify-start",
        )}
      >
        <span className="tidal-bob grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-highlight to-accent text-on-highlight shadow-lg shadow-highlight/30">
          <Waves className="size-6" />
        </span>
        <span className="text-2xl font-semibold tracking-[0.22em]">TIDAL</span>
      </div>
      <h1
        className={cn(
          "font-semibold tracking-tight",
          compact
            ? "mt-6 text-3xl/tight sm:text-4xl/tight lg:text-5xl/tight"
            : "mt-8 text-4xl/tight sm:text-5xl/tight",
        )}
      >
        <span className="block">
          {TAGLINE_LEAD.map((w, n) => word(w, n, false))}
        </span>
        <span className="block">
          {TAGLINE_TAIL.map((w, n) => word(w, TAGLINE_LEAD.length + n, true))}
        </span>
      </h1>
      <p
        className={cn(
          "tidal-rise mt-5 text-base leading-relaxed text-muted",
          compact && "hidden sm:block",
        )}
        style={{ animationDelay: "0.85s" }}
      >
        AI-powered crypto market intelligence. See the flows beneath the price —
        open interest, funding, liquidity and onchain activity — explained in
        plain language, with every figure traced to its source.
      </p>
      <ul
        className={cn(
          "mt-6 flex flex-wrap gap-2",
          compact && "hidden sm:flex sm:justify-center lg:justify-start",
        )}
      >
        {FEATURES.map(({ icon: Icon, label }, n) => (
          <li
            key={label}
            className="tidal-rise flex items-center gap-1.5 rounded-full border border-border/70 bg-[var(--t-glass)] px-3 py-1.5 text-xs text-muted backdrop-blur"
            style={{ animationDelay: `${1 + n * 0.08}s` }}
          >
            <Icon className="size-3.5 text-highlight" /> {label}
          </li>
        ))}
        <li
          className="tidal-rise flex items-center gap-1.5 rounded-full px-1 py-1.5 text-xs text-subtle"
          style={{ animationDelay: "1.35s" }}
        >
          <Activity className="size-3.5" /> Live CoinGecko data
        </li>
      </ul>
    </div>
  );
}
