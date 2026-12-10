import { handle } from "@/lib/api";
import { isAdmin } from "@/lib/admin";
import { getOwner, walletOf } from "@/lib/session";
import { getStore, isSupabaseConfigured } from "@/lib/store";

export async function GET() {
  return handle(async () => {
    const owner = await getOwner();
    const admin = await isAdmin();
    return {
      wallet: walletOf(owner),
      anonymous: owner.startsWith("anon:"),
      admin,
      // Storage details are operational info: admins only.
      ...(admin
        ? { storage: getStore().kind, supabase: isSupabaseConfigured() }
        : {}),
    };
  });
}
