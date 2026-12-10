import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { completePasswordReset, passwordProblem } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { signInAs } from "@/lib/session";

const Body = z.object({
  accessToken: z.string().min(20).max(4000),
  password: z.string().max(200),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    if (!rateLimit(`reset:ip:${clientIp(req.headers)}`, 10, 15 * 60_000).ok)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "Too many attempts. Please try again later.",
      );
    const b = Body.parse(await req.json());
    const problem = passwordProblem(b.password);
    if (problem) throw new HttpError(400, "WEAK_PASSWORD", problem);
    const { userId } = await completePasswordReset(b.accessToken, b.password);
    // The reset link proved control of the email, so sign the user in.
    await signInAs(`user:${userId}`);
    return { ok: true };
  });
}
