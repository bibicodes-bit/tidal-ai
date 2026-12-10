import { Waves } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn } from "@/components/ui/cn";

/** Centered glass card over the ocean, for single-purpose sign-in pages. */
export function AuthCard({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="relative grid min-h-dvh place-items-center px-5 pb-28 pt-20">
      <Link
        href="/"
        className="absolute left-5 top-5 flex items-center gap-2 sm:left-8 sm:top-6"
        aria-label="TIDAL home"
      >
        <span className="tidal-bob grid size-9 place-items-center rounded-xl bg-gradient-to-br from-highlight to-accent text-on-highlight">
          <Waves className="size-4" />
        </span>
        <span className="text-sm font-semibold tracking-[0.22em]">TIDAL</span>
      </Link>
      <div className="absolute right-5 top-5 sm:right-8 sm:top-6">
        <ThemeToggle />
      </div>
      <div
        className={cn(
          "tidal-rise w-full rounded-3xl border border-border/70 bg-[var(--t-glass)] p-6 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-8",
          wide ? "max-w-lg" : "max-w-md",
        )}
      >
        {children}
      </div>
    </div>
  );
}
