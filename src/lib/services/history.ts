import "server-only";
import { getOwner } from "../session";
import { getStore } from "../store";

/** Record a "previous investigation" for the current user. Best-effort; never blocks a response. */
export async function logInvestigation(
  type: string,
  subject: string,
  href: string,
) {
  try {
    const owner = await getOwner();
    await getStore().logInvestigation({ owner, type, subject, href });
  } catch {
    /* history is non-critical */
  }
}
