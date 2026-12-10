"use client";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Mail,
  TriangleAlert,
  UserPlus,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Input, Label } from "@/components/ui/input";
import { setEntry } from "@/lib/entry";
import { hardNavigate } from "@/lib/hard-navigate";
import { passwordProblem } from "@/lib/password-rules";
import { apiFetch, type ApiError } from "@/lib/use-api";
import { useUrlFragment } from "@/lib/use-url-fragment";

export type AuthMode = "signin" | "signup" | "forgot";

const COPY: Record<AuthMode, { title: string; sub: string }> = {
  signin: {
    title: "Welcome back",
    sub: "Sign in to pick up your watchlist, alerts and reports.",
  },
  signup: {
    title: "Create your account",
    sub: "Free. Keep your watchlist, alerts and reports on every device.",
  },
  forgot: {
    title: "Reset your password",
    sub: "Enter your account email and we'll send you a reset link.",
  },
};

const fieldClass =
  "h-11 rounded-xl border-border/70 bg-[var(--t-glass)] backdrop-blur focus-visible:border-highlight/60";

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
        className={cn(fieldClass, "pr-11")}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-subtle hover:text-fg"
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/**
 * Sign in / create account / forgot password, plus "continue as guest".
 * Used by the first-visit welcome gate and the /login page.
 */
export function AuthPanel({
  next,
  initialMode = "signin",
  initialNotice = null,
  handleEmailLinks = false,
  onGuest,
  onWallet,
  autoFocus = false,
}: {
  /** Where to go after signing in (evaluated at that moment). */
  next: () => string;
  initialMode?: AuthMode;
  initialNotice?: string | null;
  /** On /login: finish sign-in from the confirmation email's link. */
  handleEmailLinks?: boolean;
  onGuest?: () => void;
  onWallet?: () => void;
  autoFocus?: boolean;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);

  // Confirmation-email link: Supabase puts a short-lived token (or an error)
  // in the URL fragment; the server verifies the token and signs the user in.
  const frag = useUrlFragment();
  const linkToken =
    handleEmailLinks && frag?.get("type") === "signup"
      ? frag.get("access_token")
      : null;
  const rawLinkError = handleEmailLinks
    ? (frag?.get("error_description") ?? null)
    : null;
  const [linkDismissed, setLinkDismissed] = useState(false);
  const [confirmFailed, setConfirmFailed] = useState<string | null>(null);
  const confirming = Boolean(linkToken) && !confirmFailed;
  const linkError = linkDismissed
    ? null
    : (confirmFailed ??
      (rawLinkError
        ? /expired|invalid/i.test(rawLinkError)
          ? "That confirmation link has expired or was already used. Try signing in — or create the account again to get a new link."
          : rawLinkError
        : null));
  const started = useRef(false);

  const finish = (needsUsername: boolean) => {
    setEntry("member");
    const dest = next();
    hardNavigate(
      needsUsername ? `/welcome?next=${encodeURIComponent(dest)}` : dest,
    );
  };

  useEffect(() => {
    if (!linkToken || started.current) return;
    started.current = true;
    apiFetch<{ needsUsername: boolean }>("/api/auth/confirm", {
      method: "POST",
      body: JSON.stringify({ accessToken: linkToken }),
    })
      .then((r) => {
        setEntry("member");
        const dest = next();
        hardNavigate(
          r.needsUsername ? `/welcome?next=${encodeURIComponent(dest)}` : dest,
        );
      })
      .catch((e: ApiError) => setConfirmFailed(e.message));
  }, [linkToken, next]);

  const switchMode = (m: AuthMode) => {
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
          { method: "POST", body: JSON.stringify({ email, password }) },
        );
        finish(r.needsUsername);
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

  const pwHint =
    mode === "signup" && password ? passwordProblem(password) : null;
  const shownError = error ?? linkError;

  return (
    <div
      className="tidal-rise w-full max-w-md rounded-3xl border border-border/70 bg-[var(--t-glass)] p-6 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-8"
      style={{ animationDelay: "0.35s" }}
    >
      <div className="mb-5">
        <h2 className="text-xl font-semibold tracking-tight">
          {COPY[mode].title}
        </h2>
        <p className="mt-1 text-sm text-muted">{COPY[mode].sub}</p>
      </div>

      {mode !== "forgot" ? (
        <div
          role="tablist"
          aria-label="Sign in or create an account"
          className="relative mb-5 grid grid-cols-2 rounded-xl border border-border/70 bg-surface-2/60 p-1"
        >
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-surface shadow-sm transition-transform duration-300 ease-out"
            style={{
              transform:
                mode === "signup" ? "translateX(100%)" : "translateX(0)",
            }}
          />
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={cn(
                "relative z-10 rounded-lg py-2 text-sm font-medium transition-colors",
                mode === m ? "text-fg" : "text-muted hover:text-fg",
              )}
            >
              {m === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>
      ) : null}

      <div aria-live="polite">
        {confirming ? (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-surface-2/70 p-3 text-sm"
          >
            <Loader2 className="size-4 animate-spin" /> Confirming your email
            and signing you in…
          </div>
        ) : null}
        {notice && !shownError ? (
          <div
            role="status"
            className="mb-4 flex items-start gap-2 rounded-xl border border-pos/25 bg-pos-soft p-3 text-sm text-fg"
          >
            <Mail className="mt-0.5 size-4 shrink-0 text-pos" /> {notice}
          </div>
        ) : null}
        {shownError ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-neg/25 bg-neg-soft p-3 text-sm text-fg"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-neg" />{" "}
            {shownError}
          </div>
        ) : null}
      </div>

      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <div>
          <Label htmlFor="auth-email">Email</Label>
          <Input
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoFocus={autoFocus}
            required
            maxLength={254}
            placeholder="you@example.com"
            className={fieldClass}
          />
        </div>
        {mode !== "forgot" ? (
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="auth-password">Password</Label>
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
              id="auth-password"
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
          className="h-11 w-full rounded-xl text-sm"
          disabled={busy || confirming}
        >
          {busy ? (
            <Loader2 className="animate-spin" />
          ) : mode === "signin" ? (
            <LogIn />
          ) : mode === "signup" ? (
            <UserPlus />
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
      ) : onGuest || onWallet ? (
        <>
          <div className="my-5 flex items-center gap-3 text-xs text-subtle">
            <span className="h-px flex-1 bg-border" /> or{" "}
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="space-y-2">
            {onGuest ? (
              <Button
                type="button"
                variant="secondary"
                className="group h-11 w-full rounded-xl text-sm"
                onClick={onGuest}
              >
                Continue as guest
                <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
              </Button>
            ) : null}
            {onWallet ? (
              <button
                type="button"
                onClick={onWallet}
                className="flex w-full items-center justify-center gap-1.5 py-1.5 text-sm text-muted hover:text-fg"
              >
                <Wallet className="size-4" /> Sign in with a Solana wallet
              </button>
            ) : null}
          </div>
          <p className="mt-4 text-center text-xs text-subtle">
            Guests can explore everything. Anything you save as a guest moves
            into your account when you sign in.
          </p>
        </>
      ) : null}
    </div>
  );
}
