import "server-only";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { isSupabaseConfigured } from "./store";

/**
 * Profile pictures. Every upload is decoded and re-encoded to a 256×256 WebP:
 * this normalises size and format and drops all metadata (EXIF, including any
 * GPS location from phone photos). Files get random names.
 *
 * Storage: Supabase Storage bucket "avatars" (public read, server-only write),
 * or `.data/avatars/` served by /api/avatar/[file] when using the file store.
 */

export const AVATAR_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const SIZE = 256;
const BUCKET = "avatars";
const LOCAL_DIR = path.join(process.cwd(), ".data", "avatars");
const FILE_RE = /^[0-9a-f-]{36}\.webp$/;

export class AvatarError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AvatarError";
  }
}

const ACCEPTED = new Set(["jpeg", "png", "webp", "gif", "avif", "heif"]);

/** Validate, auto-rotate, crop to a square, resize and strip metadata. */
export async function processAvatar(input: Buffer): Promise<Buffer> {
  if (input.length > AVATAR_MAX_UPLOAD_BYTES)
    throw new AvatarError("Images must be 5 MB or smaller.");
  // limitInputPixels guards against decompression bombs.
  const meta = await sharp(input, { limitInputPixels: 40_000_000 })
    .metadata()
    .catch(() => null);
  if (!meta) throw new AvatarError("That file isn't a readable image.");
  if (!meta.format || !ACCEPTED.has(meta.format))
    throw new AvatarError("Use a JPEG, PNG, WebP, GIF or AVIF image.");
  return sharp(input, { limitInputPixels: 40_000_000 }) // first frame only
    .rotate() // apply EXIF orientation before metadata is dropped
    .resize(SIZE, SIZE, { fit: "cover", position: "attention" })
    .webp({ quality: 82 })
    .toBuffer(); // sharp writes no metadata unless asked to
}

function storage() {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ).storage.from(BUCKET);
}

/** Store a processed avatar and return its public URL. */
export async function storeAvatar(webp: Buffer): Promise<string> {
  const name = `${randomUUID()}.webp`;
  if (isSupabaseConfigured()) {
    const { error } = await storage().upload(name, webp, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) {
      console.warn("[tidal] avatar upload failed:", error.message);
      throw new AvatarError(
        /bucket not found/i.test(error.message)
          ? "Profile picture storage isn't set up yet."
          : "Could not save the picture. Please try again.",
      );
    }
    return storage().getPublicUrl(name).data.publicUrl;
  }
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_DIR, name), webp);
  return `/api/avatar/${name}`;
}

/** Delete a previously stored avatar. Ignores URLs TIDAL did not create. */
export async function removeAvatar(url: string | null | undefined) {
  if (!url) return;
  const name = url.split("/").pop()?.split("?")[0] ?? "";
  if (!FILE_RE.test(name)) return;
  try {
    if (url.startsWith("/api/avatar/"))
      await fs.unlink(path.join(LOCAL_DIR, name));
    else if (
      isSupabaseConfigured() &&
      url.startsWith(
        `${process.env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`,
      )
    )
      await storage().remove([name]);
  } catch (e) {
    console.warn(
      "[tidal] could not delete old avatar:",
      e instanceof Error ? e.message : e,
    );
  }
}

/** Read a locally stored avatar (file store only). */
export async function readLocalAvatar(name: string): Promise<Buffer | null> {
  if (!FILE_RE.test(name)) return null;
  return fs.readFile(path.join(LOCAL_DIR, name)).catch(() => null);
}
