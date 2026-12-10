"use client";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Mail,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMe } from "@/components/layout/me-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { Input, Label } from "@/components/ui/input";
import { hardNavigate, safeNextPath } from "@/lib/hard-navigate";
import { passwordProblem } from "@/lib/password-rules";
import { apiFetch, type ApiError } from "@/lib/use-api";
import { useUrlFragment } from "@/lib/use-url-fragment";

type Mode = "signin" | "signup" | "forgot";

function PasswordInput({
  value,
  onChange,
  autoComplete,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  id: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        maxLength={200}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-subtle hover:text-fg"
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginClient() {
  const sp = useSearchParams();
  const next = safeNextPath(sp.get("next"));
  const { me } = useMe();
  const [mode, setMode] = useState<Mode>(
    sp.get("mode") === "signup" ? "signup" : "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    sp.get("confirmed")
      ? "Your email is confirmed. Sign in to continue."
      : null,
  );
  // Returning from the confirmation email: Supabase puts a short-lived access
  // token (or an error) in the URL fragment. The token is handed to the
  // server, which verifies it and signs the user in.
  const frag = useUrlFragment();
  const signupToken =
    frag?.get("type") === "signup" ? frag.get("access_token") : null;
  const rawLinkError = frag?.get("error_description") ?? null;
  const [linkDismissed, setLinkDismissed] = useState(false);
  const [confirmFailed, setConfirmFailed] = useState<string | null>(null);
  const confirming = Boolean(signupToken) && !confirmFailed;
  const linkError = linkDismissed
    ? null
    : (confirmFailed ??
      (rawLinkError
        ? /expired|invalid/i.test(rawLinkError)
          ? "That confirmation link has expired or was already used. Try signing in — or create the account again to get a new link."
          : rawLinkError
        : null));
  const started = useRef(false);

  useEffect(() => {
    if (!signupToken || started.current) return;
    started.current = true;
    apiFetch<{ needsUsername: boolean }>("/api/auth/confirm", {
      method: "POST",
      body: JSON.stringify({ accessToken: signupToken }),
    })
      .then((r) =>
        hardNavigate(
          r.needsUsername ? `/welcome?next=${encodeURIComponent(next)}` : next,
        ),
      )
      .catch((e: ApiError) => setConfirmFailed(e.message));
  }, [signupToken, next]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setNotice(null);
    setLinkDismissed(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLinkDismissed(true);
    if (mode === "signup") {
      const problem = passwordProblem(password);
      if (problem) return setError(problem);
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        const r = await apiFetch<{ needsUsername: boolean }>(
          "/api/auth/login",
          {
            method: "POST",
            body: JSON.stringify({ email, password }),
          },
        );
        hardNavigate(
          r.needsUsername ? `/welcome?next=${encodeURIComponent(next)}` : next,
        );
        return;
      }
      const r = await apiFetch<{ message: string }>(
        mode === "signup" ? "/api/auth/signup" : "/api/auth/forgot",
        {
          method: "POST",
          body: JSON.stringify(
            mode === "signup" ? { email, password } : { email },
          ),
        },
      );
      setNotice(r.message);
      setPassword("");
      if (mode === "signup") setMode("signin");
    } catch (err) {
      setError((err as ApiError).message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  if (me?.signedIn)
    return (
      <div className="mx-auto max-w-md animate-fade-up py-10 text-center">
        <CheckCircle2 className="mx-auto size-8 text-pos" />
        <h1 className="mt-3 text-xl font-semibold">You&apos;re signed in</h1>
        <p className="mt-1 text-sm text-muted">
          {me.profile
            ? `@${me.profile.username}`
            : "Finish setting up your profile."}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button asChild variant="primary">
            <Link href={me.needsUsername ? "/welcome" : "/profile"}>
              {me.needsUsername ? "Choose a username" : "Go to profile"}
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/">Dashboard</Link>
          </Button>
        </div>
      </div>
    );

  const pwHint =
    mode === "signup" && password ? passwordProblem(password) : null;

  return (
    <div className="mx-auto max-w-md animate-fade-up py-6">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          {mode === "signup"
            ? "Create your TIDAL account"
            : mode === "forgot"
              ? "Reset your password"
              : "Sign in to TIDAL"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {mode === "forgot"
            ? "Enter your account email and we'll send you a reset link."
            : "Keep your watchlist, alerts, reports and profile across devices."}
        </p>
      </div>

      {me && !me.emailAuthAvailable ? (
        <div className="mb-4 rounded-2xl border border-warn/25 bg-warn-soft p-4 text-sm text-muted">
          Email sign-in isn&apos;t available on this server. You can still sign
          in with a Solana wallet.
        </div>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          {mode !== "forgot" ? (
            <div
              role="tablist"
              aria-label="Sign in or create account"
              className="mb-5 grid grid-cols-2 rounded-xl border border-border bg-surface-2 p-1"
            >
              {(["signin", "signup"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => switchMode(m)}
                  className={cn(
                    "rounded-lg py-1.5 text-sm transition-colors",
                    mode === m
                      ? "bg-surface text-fg shadow-sm"
                      : "text-muted hover:text-fg",
                  )}
                >
                  {m === "signin" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>
          ) : null}

          {confirming ? (
            <div
              role="status"
              className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm"
            >
              <Loader2 className="size-4 animate-spin" /> Confirming your email
              and signing you in…
            </div>
          ) : null}
          {notice && !linkError ? (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-xl border border-pos/20 bg-pos-soft p-3 text-sm text-fg"
            >
              <Mail className="mt-0.5 size-4 shrink-0 text-pos" /> {notice}
            </div>
          ) : null}
          {error || linkError ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-neg/25 bg-neg-soft p-3 text-sm text-fg"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-neg" />{" "}
              {error ?? linkError}
            </div>
          ) : null}

          <form onSubmit={(e) => void submit(e)} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                maxLength={254}
                placeholder="you@example.com"
              />
            </div>
            {mode !== "forgot" ? (
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {mode === "signin" ? (
                    <button
                      type="button"
                      onClick={() => switchMode("forgot")}
                      className="mb-1.5 text-xs text-highlight hover:underline"
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </div>
                <PasswordInput
                  id="password"
                  value={password}
                  onChange={setPassword}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                />
                {mode === "signup" ? (
                  <p
                    className={cn(
                      "mt-1.5 text-xs",
                      pwHint ? "text-warn" : "text-subtle",
                    )}
                  >
                    {pwHint ??
                      "At least 8 characters, mixing letters with a number or symbol."}
                  </p>
                ) : null}
              </div>
            ) : null}
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={busy || confirming}
            >
              {busy ? (
                <Loader2 className="animate-spin" />
              ) : mode === "signin" ? (
                <LogIn />
              ) : (
                <Mail />
              )}
              {mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
            </Button>
          </form>

          {mode === "forgot" ? (
            <button
              type="button"
              onClick={() => switchMode("signin")}
              className="mt-4 w-full text-center text-sm text-highlight hover:underline"
            >
              Back to sign in
            </button>
          ) : (
            <div className="mt-5 border-t border-border pt-4 text-center">
              <Link
                href="/wallets"
                className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"
              >
                <Wallet className="size-4" /> Use a Solana wallet instead
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
      {mode === "signup" ? (
        <p className="mt-4 text-center text-xs text-subtle">
          You&apos;ll confirm your email, then choose a unique username.
          Anything you saved as a guest moves into your account.
        </p>
      ) : null}
    </div>
  );
}
