import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { normaliseEmail, passwordProblem, signUp } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const Body = z.object({
  email: z.email().max(254),
  password: z.string().max(200),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    const b = Body.parse(await req.json());
    const email = normaliseEmail(b.email);
    const allowed =
      rateLimit(`signup:ip:${clientIp(req.headers)}`, 10, 60 * 60_000).ok &&
      rateLimit(`signup:email:${email}`, 3, 60 * 60_000).ok;
    if (!allowed)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "Too many sign-up attempts. Please try again later.",
      );
    const problem = passwordProblem(b.password);
    if (problem) throw new HttpError(400, "WEAK_PASSWORD", problem);
    await signUp(email, b.password);
    // Same answer whether or not the email already has an account.
    return {
      ok: true,
      message: `We've sent a confirmation link to ${email}. Open it, then sign in.`,
    };
  });
}
