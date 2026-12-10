import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { normaliseEmail, requestPasswordReset } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const Body = z.object({ email: z.email().max(254) });

export async function POST(req: NextRequest) {
  return handle(async () => {
    const email = normaliseEmail(Body.parse(await req.json()).email);
    const ok =
      rateLimit(`forgot:ip:${clientIp(req.headers)}`, 10, 60 * 60_000).ok &&
      rateLimit(`forgot:email:${email}`, 3, 60 * 60_000).ok;
    if (!ok)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "Too many reset requests. Please try again later.",
      );
    await requestPasswordReset(email);
    // Same answer whether or not an account exists.
    return {
      ok: true,
      message: `If ${email} has a TIDAL account, a password reset link is on its way.`,
    };
  });
}
