"use client";
import { KeyRound, Loader2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { Input, Label } from "@/components/ui/input";
import { hardNavigate } from "@/lib/hard-navigate";
import { passwordProblem } from "@/lib/password-rules";
import { apiFetch, type ApiError } from "@/lib/use-api";
import { useUrlFragment } from "@/lib/use-url-fragment";

/**
 * Landing page for the password-reset email. Supabase appends a short-lived
 * access token to the URL fragment; it is sent to the server (never stored)
 * and verified there before the password changes.
 */
export function ResetPasswordClient() {
  // Derived from the link's fragment; it stays in the address bar only while
  // this page is open (fragments are never sent to any server).
  const frag = useUrlFragment();
  const token =
    frag?.get("type") === "recovery" ? frag.get("access_token") : null;
  const state = frag === null ? "checking" : token ? "ready" : "invalid";
  const linkError = frag?.get("error_description") ?? null;
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      await apiFetch("/api/auth/reset", {
        method: "POST",
        body: JSON.stringify({ accessToken: token, password }),
      });
      hardNavigate("/profile?reset=1");
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  };

  const hint = password ? passwordProblem(password) : null;
  return (
    <div className="mx-auto max-w-md animate-fade-up py-6">
      <h1 className="mb-6 text-center text-2xl font-semibold tracking-tight">
        Choose a new password
      </h1>
      <Card>
        <CardContent className="pt-5">
          {state === "checking" ? (
            <div className="flex justify-center py-6 text-muted">
              <Loader2 className="animate-spin" />
            </div>
          ) : state === "invalid" ? (
            <div className="space-y-4 text-sm">
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-neg/25 bg-neg-soft p-3"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-neg" />
                {linkError && !/expired|invalid/i.test(linkError)
                  ? linkError
                  : "This reset link has expired or was already used. Reset links work once and expire after a short time."}
              </div>
              <Button asChild variant="primary" className="w-full">
                <Link href="/login">Request a new link</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void submit(e)} className="space-y-4">
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-neg/25 bg-neg-soft p-3 text-sm"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-neg" />{" "}
                  {error}
                </div>
              ) : null}
              <div>
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  maxLength={200}
                />
                <p
                  className={cn(
                    "mt-1.5 text-xs",
                    hint ? "text-warn" : "text-subtle",
                  )}
                >
                  {hint ??
                    "At least 8 characters, mixing letters with a number or symbol."}
                </p>
              </div>
              <div>
                <Label htmlFor="confirm-password">Repeat new password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  maxLength={200}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={busy}
              >
                {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}{" "}
                Save new password
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
