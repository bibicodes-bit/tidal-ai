import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api";
import { founderReport } from "@/lib/services/founder";
import { logInvestigation } from "@/lib/services/history";
import {
  isEvmAddress,
  isSolanaAddress,
  SUPPORTED_NETWORKS,
} from "@/lib/services/onchain";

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
    if (network && !SUPPORTED_NETWORKS.some((n) => n.id === network))
      throw new HttpError(400, "BAD_REQUEST", "Unsupported network.");
    // Solana uses base58 addresses; the supported EVM chains use 0x addresses.
    const validFor = (a: string) =>
      network === "solana" ? isSolanaAddress(a) : isEvmAddress(a);
    if (address && !validFor(address))
      throw new HttpError(
        400,
        "BAD_REQUEST",
        `That does not look like a valid ${network === "solana" ? "Solana" : "EVM"} token address.`,
      );
    // Peers: CoinGecko ids for listed projects, contract addresses for onchain-only tokens.
    const badPeer = peers.find((p) =>
      coin ? !/^[a-z0-9-]{1,100}$/.test(p) : !validFor(p),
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
