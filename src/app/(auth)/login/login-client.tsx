"use client";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useMe } from "@/components/layout/me-context";
import { EntryScreen } from "@/components/entry/entry-screen";
import { Button } from "@/components/ui/button";
import { setEntry } from "@/lib/entry";
import { safeNextPath } from "@/lib/hard-navigate";

/** /login — the full-screen sign-in experience (also handles email links). */
export function LoginClient() {
  const sp = useSearchParams();
  const router = useRouter();
  const nextPath = safeNextPath(sp.get("next"));
  const next = useCallback(() => nextPath, [nextPath]);
  const { me } = useMe();

  if (me?.signedIn)
    return (
      <div className="grid min-h-dvh place-items-center px-5">
        <div className="tidal-rise w-full max-w-sm rounded-3xl border border-border/70 bg-[var(--t-glass)] p-8 text-center shadow-2xl backdrop-blur-xl">
          <CheckCircle2 className="mx-auto size-9 text-pos" />
          <h1 className="mt-3 text-xl font-semibold">You&apos;re signed in</h1>
          <p className="mt-1 text-sm text-muted">
            {me.profile
              ? `@${me.profile.username}`
              : "Finish setting up your profile."}
          </p>
          <Button
            asChild
            variant="primary"
            className="mt-6 h-11 w-full rounded-xl"
          >
            <Link href={me.needsUsername ? "/welcome" : nextPath}>
              {me.needsUsername ? "Choose a username" : "Continue"}{" "}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    );

  return (
    <EntryScreen
      next={next}
      initialMode={sp.get("mode") === "signup" ? "signup" : "signin"}
      initialNotice={
        sp.get("confirmed")
          ? "Your email is confirmed. Sign in to continue."
          : null
      }
      handleEmailLinks
      onGuest={() => {
        setEntry("guest");
        router.push(nextPath);
      }}
      onWallet={() => {
        setEntry("guest");
        router.push("/wallets");
      }}
    />
  );
}
