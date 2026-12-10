"use client";
import { Camera, CheckCircle2, Loader2, Trash2, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { MeProfile } from "@/components/layout/me-context";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { apiFetch, type ApiError } from "@/lib/use-api";
import {
  normaliseUsername,
  USERNAME_MAX,
  usernameProblem,
} from "@/lib/username";
import { UserAvatar } from "./user-avatar";

interface Check {
  value: string;
  available: boolean;
  reason: string | null;
}

/**
 * Username input with live feedback: format rules are checked instantly in
 * the browser, availability is checked with the server after a short pause.
 * The server re-validates on save, so this is guidance, not the gatekeeper.
 */
export function UsernameField({
  value,
  onChange,
  current,
  onStatus,
}: {
  value: string;
  onChange: (v: string) => void;
  /** The user's existing username (always "available" to them). */
  current?: string | null;
  onStatus?: (ok: boolean) => void;
}) {
  const [check, setCheck] = useState<Check | null>(null);
  const u = normaliseUsername(value);
  const localProblem = value ? usernameProblem(value) : null;
  const unchanged = Boolean(current) && u === current;

  useEffect(() => {
    if (!u || localProblem || unchanged) return;
    const t = setTimeout(() => {
      apiFetch<{ available: boolean; reason: string | null }>(
        `/api/profile/username?u=${encodeURIComponent(u)}`,
      )
        .then((r) => setCheck({ value: u, ...r }))
        .catch(() => setCheck(null));
    }, 350);
    return () => clearTimeout(t);
  }, [u, localProblem, unchanged]);

  const checked = check?.value === u ? check : null;
  const status: "idle" | "checking" | "ok" | "bad" = !value
    ? "idle"
    : localProblem
      ? "bad"
      : unchanged
        ? "ok"
        : checked
          ? checked.available
            ? "ok"
            : "bad"
          : "checking";
  const message =
    localProblem ??
    (unchanged
      ? "This is your current username."
      : status === "ok"
        ? "Available"
        : checked?.reason) ??
    null;

  useEffect(() => {
    onStatus?.(status === "ok");
  }, [status, onStatus]);

  return (
    <div>
      <Label htmlFor="username">Username</Label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-subtle">
          @
        </span>
        <Input
          id="username"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\s/g, ""))}
          maxLength={USERNAME_MAX}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          className="pl-7 pr-9"
          aria-describedby="username-help"
          aria-invalid={status === "bad"}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2" aria-hidden>
          {status === "checking" ? (
            <Loader2 className="size-4 animate-spin text-subtle" />
          ) : status === "ok" ? (
            <CheckCircle2 className="size-4 text-pos" />
          ) : status === "bad" ? (
            <XCircle className="size-4 text-neg" />
          ) : null}
        </span>
      </div>
      <p
        id="username-help"
        role="status"
        className={
          "mt-1.5 text-xs " +
          (status === "bad"
            ? "text-neg"
            : status === "ok"
              ? "text-pos"
              : "text-subtle")
        }
      >
        {message ??
          `3–${USERNAME_MAX} characters: letters, numbers and underscores, starting with a letter. Not case-sensitive.`}
      </p>
    </div>
  );
}

/** Upload, replace or remove the profile picture. */
export function AvatarEditor({
  profile,
  onChange,
}: {
  profile: MeProfile;
  onChange: (p: MeProfile) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);

  const upload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024)
      return toast.error("Images must be 5 MB or smaller.");
    setBusy("upload");
    try {
      const body = new FormData();
      body.append("file", file);
      const r = await apiFetch<{ profile: MeProfile }>("/api/profile/avatar", {
        method: "POST",
        body,
      });
      onChange(r.profile);
      toast.success("Profile picture updated");
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    setBusy("remove");
    try {
      const r = await apiFetch<{ profile: MeProfile }>("/api/profile/avatar", {
        method: "DELETE",
      });
      onChange(r.profile);
      toast.success("Profile picture removed");
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-center gap-4">
      <UserAvatar url={profile.avatarUrl} name={profile.username} size={72} />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy !== null}
            onClick={() => input.current?.click()}
          >
            {busy === "upload" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Camera />
            )}
            {profile.avatarUrl ? "Change picture" : "Add picture"}
          </Button>
          {profile.avatarUrl ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void remove()}
            >
              {busy === "remove" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Trash2 />
              )}
              Remove
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-subtle">
          JPEG, PNG, WebP, GIF or AVIF up to 5 MB. Cropped to a square; photo
          location and other metadata are removed.
        </p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="sr-only"
          aria-label="Choose a profile picture"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
      </div>
    </div>
  );
}
