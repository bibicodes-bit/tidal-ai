import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { normaliseEmail, signIn } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { signInAs } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    const b = Body.parse(await req.json());
    const email = normaliseEmail(b.email);
    // Slow down password guessing per address and per client.
    const ok =
      rateLimit(`login:ip:${clientIp(req.headers)}`, 30, 15 * 60_000).ok &&
      rateLimit(`login:email:${email}`, 8, 15 * 60_000).ok;
    if (!ok)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "Too many sign-in attempts. Please wait 15 minutes and try again.",
      );
    const { userId } = await signIn(email, b.password);
    const owner = `user:${userId}`;
    await signInAs(owner);
    const profile = await getStore().getProfile(owner);
    return { ok: true, needsUsername: !profile };
  });
}
