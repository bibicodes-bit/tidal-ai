import { handle } from "@/lib/api";
import { emailAuthAvailable, emailOf } from "@/lib/auth";
import { getOwner, userIdOf, walletOf } from "@/lib/session";
import { getStore } from "@/lib/store";

// Cache account emails briefly so every page load doesn't hit the Auth admin API.
const g = globalThis as unknown as {
  __tidalEmails?: Map<string, { email: string | null; at: number }>;
};
const emails = (g.__tidalEmails ??= new Map());

async function cachedEmail(userId: string) {
  const hit = emails.get(userId);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.email;
  const email = await emailOf(userId);
  emails.set(userId, { email, at: Date.now() });
  return email;
}

/** Who is signed in, and their profile. */
export async function GET() {
  return handle(async () => {
    const owner = await getOwner();
    const userId = userIdOf(owner);
    const wallet = walletOf(owner);
    const kind = userId ? "email" : wallet ? "wallet" : "guest";
    const profile =
      kind === "guest" ? null : await getStore().getProfile(owner);
    return {
      kind,
      signedIn: kind !== "guest",
      email: userId ? await cachedEmail(userId) : null,
      wallet,
      profile,
      needsUsername: kind !== "guest" && !profile,
      emailAuthAvailable: emailAuthAvailable(),
    };
  });
}
