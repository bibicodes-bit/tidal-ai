import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";
import { normaliseUsername, usernameProblem } from "@/lib/username";

/** Live availability check for the username field. */
export async function GET(req: NextRequest) {
  return handle(async () => {
    if (!rateLimit(`uname:${clientIp(req.headers)}`, 120, 60_000).ok)
      throw new HttpError(429, "RATE_LIMITED", "Slow down a little.");
    const raw = req.nextUrl.searchParams.get("u") ?? "";
    const problem = usernameProblem(raw);
    if (problem) return { available: false, reason: problem };
    const taken = await getStore().isUsernameTaken(
      normaliseUsername(raw),
      await getOwner(),
    );
    return taken
      ? { available: false, reason: "That username is already taken." }
      : { available: true, reason: null };
  });
}
