"use client";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useMe, type MeProfile } from "@/components/layout/me-context";
import { AvatarEditor, UsernameField } from "@/components/tidal/profile-fields";
import { LoadingGrid } from "@/components/tidal/primitives";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { hardNavigate, safeNextPath } from "@/lib/hard-navigate";
import { apiFetch, type ApiError } from "@/lib/use-api";

/** Required first step after signing in: choose a unique username. */
export function WelcomeClient() {
  const sp = useSearchParams();
  const next = safeNextPath(sp.get("next"));
  const { me, loading, setProfile } = useMe();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [usernameOk, setUsernameOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const onStatus = useCallback((ok: boolean) => setUsernameOk(ok), []);

  if (loading && !me) return <LoadingGrid rows={1} cols={1} />;

  if (!me?.signedIn)
    return (
      <div className="mx-auto max-w-md py-10 text-center">
        <h1 className="text-xl font-semibold">Sign in first</h1>
        <p className="mt-1 text-sm text-muted">
          Profiles belong to signed-in accounts.
        </p>
        <Button asChild variant="primary" className="mt-5">
          <Link href="/login">Sign in or create an account</Link>
        </Button>
      </div>
    );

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
      setProfile(r.profile);
      toast.success(`Welcome, @${r.profile.username}!`);
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const p = me.profile;
  return (
    <div className="mx-auto max-w-lg animate-fade-up py-6">
      <div className="mb-6 text-center">
        <Sparkles className="mx-auto size-7 text-accent" />
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {p ? "Add a profile picture" : "Choose your username"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {p
            ? "Optional — you can always change it later on your profile."
            : "Your username is unique on TIDAL and identifies your account."}
        </p>
      </div>
      <Card>
        <CardContent className="pt-5">
          {!p ? (
            <form onSubmit={(e) => void save(e)} className="space-y-4">
              <UsernameField
                value={username}
                onChange={setUsername}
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
                  placeholder="How your name appears in TIDAL"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={busy || !usernameOk}
              >
                {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}{" "}
                Continue
              </Button>
            </form>
          ) : (
            <div className="space-y-5">
              <AvatarEditor profile={p} onChange={setProfile} />
              <Button
                type="button"
                variant="primary"
                className="w-full"
                onClick={() => hardNavigate(next)}
              >
                <ArrowRight /> {p.avatarUrl ? "Continue" : "Skip for now"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
