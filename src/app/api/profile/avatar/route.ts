import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api";
import {
  AVATAR_MAX_UPLOAD_BYTES,
  AvatarError,
  processAvatar,
  removeAvatar,
  storeAvatar,
} from "@/lib/avatars";
import { rateLimit } from "@/lib/rate-limit";
import { getOwner, isSignedIn } from "@/lib/session";
import { getStore } from "@/lib/store";

async function requireProfile() {
  const owner = await getOwner();
  if (!isSignedIn(owner))
    throw new HttpError(
      401,
      "UNAUTHORIZED",
      "Sign in to add a profile picture.",
    );
  const profile = await getStore().getProfile(owner);
  if (!profile)
    throw new HttpError(400, "USERNAME_REQUIRED", "Choose a username first.");
  return { owner, profile };
}

/** Upload a new profile picture (multipart field "file"). */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const { owner, profile } = await requireProfile();
    if (!rateLimit(`avatar:${owner}`, 10, 60 * 60_000).ok)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "Too many uploads. Please try again later.",
      );
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > AVATAR_MAX_UPLOAD_BYTES + 64 * 1024)
      throw new HttpError(413, "TOO_LARGE", "Images must be 5 MB or smaller.");
    const file = (await req.formData()).get("file");
    if (!(file instanceof File))
      throw new HttpError(400, "BAD_REQUEST", "Choose an image to upload.");
    if (file.size > AVATAR_MAX_UPLOAD_BYTES)
      throw new HttpError(413, "TOO_LARGE", "Images must be 5 MB or smaller.");
    try {
      const webp = await processAvatar(Buffer.from(await file.arrayBuffer()));
      const url = await storeAvatar(webp);
      const updated = await getStore().saveProfile(owner, { avatarUrl: url });
      await removeAvatar(profile.avatarUrl);
      return { profile: updated };
    } catch (e) {
      if (e instanceof AvatarError)
        throw new HttpError(400, "INVALID_IMAGE", e.message);
      throw e;
    }
  });
}

/** Remove the profile picture. */
export async function DELETE() {
  return handle(async () => {
    const { owner, profile } = await requireProfile();
    const updated = await getStore().saveProfile(owner, { avatarUrl: null });
    await removeAvatar(profile.avatarUrl);
    return { profile: updated };
  });
}
