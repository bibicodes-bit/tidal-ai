import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { getOwner, isSignedIn } from "@/lib/session";
import { getStore, UsernameTakenError } from "@/lib/store";
import { normaliseUsername, usernameProblem } from "@/lib/username";

const Body = z.object({
  username: z.string().max(40).optional(),
  displayName: z.string().trim().max(50).nullable().optional(),
});

export async function PUT(req: NextRequest) {
  return handle(async () => {
    const owner = await getOwner();
    if (!isSignedIn(owner))
      throw new HttpError(401, "UNAUTHORIZED", "Sign in to create a profile.");
    const b = Body.parse(await req.json());
    const store = getStore();
    const existing = await store.getProfile(owner);
    let username: string | undefined;
    if (b.username !== undefined) {
      const problem = usernameProblem(b.username);
      if (problem) throw new HttpError(400, "INVALID_USERNAME", problem);
      username = normaliseUsername(b.username);
    }
    if (!existing && !username)
      throw new HttpError(
        400,
        "USERNAME_REQUIRED",
        "Choose a username to continue.",
      );
    try {
      const profile = await store.saveProfile(owner, {
        ...(username !== undefined ? { username } : {}),
        ...(b.displayName !== undefined
          ? { displayName: b.displayName ? b.displayName : null }
          : {}),
      });
      return { profile };
    } catch (e) {
      if (e instanceof UsernameTakenError)
        throw new HttpError(409, "USERNAME_TAKEN", e.message);
      throw e;
    }
  });
}
