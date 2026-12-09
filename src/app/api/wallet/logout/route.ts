import { handle } from "@/lib/api";
import { logoutWallet } from "@/lib/session";

export async function POST() {
  return handle(async () => {
    await logoutWallet();
    return { ok: true };
  });
}
