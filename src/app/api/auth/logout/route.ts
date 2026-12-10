import { handle } from "@/lib/api";
import { signOut } from "@/lib/session";

export async function POST() {
  return handle(async () => {
    await signOut();
    return { ok: true };
  });
}
