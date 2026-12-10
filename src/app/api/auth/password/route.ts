import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { changePassword, passwordProblem } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getOwner, userIdOf } from "@/lib/session";

const Body = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().max(200),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    const userId = userIdOf(await getOwner());
    if (!userId)
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Only email accounts have a password.",
      );
    if (!rateLimit(`password:${userId}`, 5, 15 * 60_000).ok)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "Too many attempts. Please wait 15 minutes.",
      );
    const b = Body.parse(await req.json());
    const problem = passwordProblem(b.newPassword);
    if (problem) throw new HttpError(400, "WEAK_PASSWORD", problem);
    await changePassword(userId, b.currentPassword, b.newPassword);
    return { ok: true };
  });
}
