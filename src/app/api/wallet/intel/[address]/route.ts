import { PublicKey } from "@solana/web3.js";
import { handle, HttpError } from "@/lib/api";
import { getWalletIntel } from "@/lib/services/wallet";

/** Read-only wallet intelligence for any public Solana address. */
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/wallet/intel/[address]">,
) {
  return handle(async () => {
    const { address } = await ctx.params;
    try {
      new PublicKey(address);
    } catch {
      throw new HttpError(400, "BAD_REQUEST", "Invalid Solana address.");
    }
    return getWalletIntel(address);
  });
}
