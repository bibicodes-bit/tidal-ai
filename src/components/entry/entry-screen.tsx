"use client";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { AuthPanel, type AuthMode } from "./auth-panel";
import { TidalBrand } from "./brand";

/**
 * The welcome / sign-in screen: brand and tagline beside the sign-in panel,
 * over the animated ocean (rendered by the caller). Responsive: stacked on
 * phones, side by side on wide screens.
 */
export function EntryScreen({
  next,
  initialMode,
  initialNotice,
  handleEmailLinks,
  onGuest,
  onWallet,
  autoFocus,
  titleId,
}: {
  next: () => string;
  initialMode?: AuthMode;
  initialNotice?: string | null;
  handleEmailLinks?: boolean;
  onGuest?: () => void;
  onWallet?: () => void;
  autoFocus?: boolean;
  titleId?: string;
}) {
  return (
    <div className="relative min-h-dvh">
      <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <div className="relative z-10 mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-8 px-5 pb-28 pt-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pb-16">
        <div id={titleId}>
          <TidalBrand compact />
        </div>
        <div className="flex justify-center lg:justify-end">
          <AuthPanel
            next={next}
            initialMode={initialMode}
            initialNotice={initialNotice}
            handleEmailLinks={handleEmailLinks}
            onGuest={onGuest}
            onWallet={onWallet}
            autoFocus={autoFocus}
          />
        </div>
      </div>
    </div>
  );
}
