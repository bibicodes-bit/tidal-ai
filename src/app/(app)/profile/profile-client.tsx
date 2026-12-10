"use client";
import {
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Save,
  UserRound,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useMe, type MeProfile } from "@/components/layout/me-context";
import { AvatarEditor, UsernameField } from "@/components/tidal/profile-fields";
import { LoadingGrid, PageHeader } from "@/components/tidal/primitives";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { Input, Label } from "@/components/ui/input";
import { fmtDateTime, shortAddr } from "@/lib/format";
import { clearEntry } from "@/lib/entry";
import { hardNavigate } from "@/lib/hard-navigate";
import { passwordProblem } from "@/lib/password-rules";
import { apiFetch, type ApiError } from "@/lib/use-api";

function ProfileForm({
  profile,
  onSaved,
}: {
  profile: MeProfile;
  onSaved: (p: MeProfile) => void;
}) {
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.displayName ?? "");
  const [usernameOk, setUsernameOk] = useState(true);
  const [busy, setBusy] = useState(false);
  const onStatus = useCallback((ok: boolean) => setUsernameOk(ok), []);
  const dirty =
    username.trim().toLowerCase() !== profile.username ||
    (displayName.trim() || null) !== (profile.displayName ?? null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await apiFetch<{ profile: MeProfile }>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          username,
          displayName: displayName.trim() || null,
        }),
      });
      onSaved(r.profile);
      setUsername(r.profile.username);
      toast.success("Profile saved");
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-4">
      <UsernameField
        value={username}
        onChange={setUsername}
        current={profile.username}
        onStatus={onStatus}
      />
      <div>
        <Label htmlFor="display-name">Display name (optional)</Label>
        <Input
          id="display-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={50}
          autoComplete="name"
        />
      </div>
      <Button
        type="submit"
        variant="primary"
        disabled={busy || !dirty || !usernameOk}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Save />} Save changes
      </Button>
    </form>
  );
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hint = next ? passwordProblem(next) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (hint) return setError(hint);
    if (next !== confirm) return setError("The new passwords don't match.");
    setBusy(true);
    try {
      await apiFetch("/api/auth/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      setCurrent("");
      setNext("");
      setConfirm("");
      toast.success("Password changed");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-neg/25 bg-neg-soft p-3 text-sm"
        >
          {error}
        </p>
      ) : null}
      <div>
        <Label htmlFor="current-password">Current password</Label>
        <Input
          id="current-password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
          maxLength={200}
        />
      </div>
      <div>
        <Label htmlFor="new-password">New password</Label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
          maxLength={200}
        />
        <p className={cn("mt-1.5 text-xs", hint ? "text-warn" : "text-subtle")}>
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
        variant="secondary"
        disabled={busy || !current || !next || !confirm}
      >
        {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Change
        password
      </Button>
    </form>
  );
}

export function ProfileClient() {
  const sp = useSearchParams();
  const { me, loading, setProfile } = useMe();
  const [signingOut, setSigningOut] = useState(false);
  const announced = useRef(false);

  useEffect(() => {
    if (sp.get("reset") && !announced.current) {
      announced.current = true;
      toast.success("Password updated — you're signed in.");
    }
  }, [sp]);

  if (loading && !me) return <LoadingGrid rows={2} cols={1} />;

  if (!me?.signedIn)
    return (
      <div className="animate-fade-up">
        <PageHeader
          icon={<UserRound className="size-5" />}
          eyebrow="Account"
          title="Profile"
          description="Create an account to keep your watchlist, alerts, reports and preferences across devices."
        />
        <Card className="max-w-xl">
          <CardContent className="space-y-3 pt-5 text-sm">
            <p className="text-muted">
              You&apos;re browsing as a guest. Anything you save now moves into
              your account when you sign in.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="primary">
                <Link href="/login?next=/profile">
                  <LogIn /> Sign in
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/login?mode=signup&next=/profile">
                  <Mail /> Create account
                </Link>
              </Button>
              <Button asChild variant="ghost">
                <Link href="/wallets">
                  <Wallet /> Use a wallet
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );

  const p = me.profile;
  if (!p) return <LoadingGrid rows={1} cols={1} />; // the profile gate redirects to /welcome

  const signOut = async () => {
    setSigningOut(true);
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(
      () => undefined,
    );
    clearEntry();
    hardNavigate("/");
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<UserRound className="size-5" />}
        eyebrow="Account"
        title="Profile"
        description="Your username, picture and sign-in details."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Public profile</CardTitle>
              <CardDescription>
                Your username is unique across TIDAL.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <AvatarEditor profile={p} onChange={setProfile} />
            <div className="border-t border-border pt-5">
              <ProfileForm profile={p} onSaved={setProfile} />
            </div>
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Sign-in</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                {me.kind === "email" ? (
                  <Mail className="size-4 text-muted" />
                ) : (
                  <Wallet className="size-4 text-muted" />
                )}
                <span className="text-muted">
                  {me.kind === "email" ? "Email" : "Solana wallet"}:
                </span>
                <span className="truncate font-medium">
                  {me.kind === "email"
                    ? me.email
                    : me.wallet
                      ? shortAddr(me.wallet, 6)
                      : ""}
                </span>
              </div>
              <div className="text-xs text-subtle">
                Member since {fmtDateTime(p.createdAt)}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void signOut()}
                disabled={signingOut}
              >
                {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />}{" "}
                Sign out
              </Button>
            </CardContent>
          </Card>
          {me.kind === "email" ? (
            <Card>
              <CardHeader>
                <CardTitle>Password</CardTitle>
              </CardHeader>
              <CardContent>
                <ChangePassword />
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
