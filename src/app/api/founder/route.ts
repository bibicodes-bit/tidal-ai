import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api";
import { founderReport } from "@/lib/services/founder";
import { logInvestigation } from "@/lib/services/history";
import { isEvmAddress, isSolanaAddress } from "@/lib/services/onchain";

export async function GET(req: NextRequest) {
  return handle(async () => {
    const sp = req.nextUrl.searchParams;
    const coin = sp.get("coin") ?? undefined;
    const network = sp.get("network") ?? undefined;
    const address = sp.get("address") ?? undefined;
    const peers = (sp.get("peers") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (coin && !/^[a-z0-9-]{1,100}$/.test(coin))
      throw new HttpError(400, "BAD_REQUEST", "Invalid coin id.");
    if (!coin && !(network && address))
      throw new HttpError(
        400,
        "BAD_REQUEST",
        "Select a coin or enter a network and contract address.",
      );
    if (address && !(isSolanaAddress(address) || isEvmAddress(address)))
      throw new HttpError(400, "BAD_REQUEST", "Invalid contract address.");
    // Peers: CoinGecko ids for listed projects, contract addresses for onchain-only tokens.
    const badPeer = peers.find((p) =>
      coin
        ? !/^[a-z0-9-]{1,100}$/.test(p)
        : !(isSolanaAddress(p) || isEvmAddress(p)),
    );
    if (badPeer)
      throw new HttpError(
        400,
        "BAD_REQUEST",
        coin
          ? "Competitors must be CoinGecko ids (e.g. raydium)."
          : "Competitors must be token contract addresses.",
      );
    const r = await founderReport({ coin, network, address, peers });
    await logInvestigation(
      "founder",
      `${r.coin?.name ?? r.token?.token.symbol ?? "Project"} founder report`,
      `/founder?${sp.toString()}`,
    );
    return r;
  });
}
