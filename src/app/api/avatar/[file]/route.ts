import { NextResponse } from "next/server";
import { connection } from "next/server";
import { readLocalAvatar } from "@/lib/avatars";

/** Serves profile pictures stored locally (file store only). */
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/avatar/[file]">,
) {
  await connection();
  const { file } = await ctx.params;
  const buf = await readLocalAvatar(file);
  if (!buf) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": "image/webp",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
