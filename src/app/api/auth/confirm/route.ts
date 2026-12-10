import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { userFromEmailLink } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { signInAs } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z.object({ accessToken: z.string().min(20).max(4000) });

/** Sign in from the email-confirmation link (token verified server-side). */
export async function POST(req: NextRequest) {
  return handle(async () => {
    if (!rateLimit(`confirm:ip:${clientIp(req.headers)}`, 20, 15 * 60_000).ok)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "Too many attempts. Please try again later.",
      );
    const { accessToken } = Body.parse(await req.json());
    const { userId } = await userFromEmailLink(accessToken);
    const owner = `user:${userId}`;
    await signInAs(owner);
    return { ok: true, needsUsername: !(await getStore().getProfile(owner)) };
  });
}
