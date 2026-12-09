import { handle, HttpError } from "@/lib/api";
import {
  buildTokenReport,
  isEvmAddress,
  isSolanaAddress,
  SUPPORTED_NETWORKS,
} from "@/lib/services/onchain";
import { logInvestigation } from "@/lib/services/history";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/onchain/token/[network]/[address]">,
) {
  return handle(async () => {
    const { network, address } = await ctx.params;
    if (!SUPPORTED_NETWORKS.some((n) => n.id === network))
      throw new HttpError(400, "BAD_REQUEST", "Unsupported network.");
    const valid =
      network === "solana" ? isSolanaAddress(address) : isEvmAddress(address);
    if (!valid)
      throw new HttpError(
        400,
        "BAD_REQUEST",
        `That does not look like a valid ${network === "solana" ? "Solana" : "EVM"} token address.`,
      );
    const r = await buildTokenReport(network, address);
    await logInvestigation(
      "token",
      `${r.token.symbol ?? address} token report`,
      `/memecoins/token/${network}/${address}`,
    );
    return r;
  });
}
