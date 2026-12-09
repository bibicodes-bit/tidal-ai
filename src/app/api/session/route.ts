import { handle } from "@/lib/api";
import { getOwner, walletOf } from "@/lib/session";
import { getStore, isSupabaseConfigured } from "@/lib/store";

export async function GET() {
  return handle(async () => {
    const owner = await getOwner();
    return {
      wallet: walletOf(owner),
      anonymous: owner.startsWith("anon:"),
      storage: getStore().kind,
      supabase: isSupabaseConfigured(),
    };
  });
}
