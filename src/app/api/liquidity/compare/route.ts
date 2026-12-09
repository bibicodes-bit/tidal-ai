import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api";
import { comparePools } from "@/lib/services/liquidity";
import {
  isEvmAddress,
  isSolanaAddress,
  SUPPORTED_NETWORKS,
} from "@/lib/services/onchain";

export async function GET(req: NextRequest) {
  return handle(() => {
    const network = req.nextUrl.searchParams.get("network") ?? "solana";
    if (!SUPPORTED_NETWORKS.some((n) => n.id === network))
      throw new HttpError(400, "BAD_REQUEST", "Unsupported network.");
    const pools = (req.nextUrl.searchParams.get("pools") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!pools.length)
      throw new HttpError(
        400,
        "BAD_REQUEST",
        "Provide at least one pool address.",
      );
    const bad = pools.find(
      (p) => !(network === "solana" ? isSolanaAddress(p) : isEvmAddress(p)),
    );
    if (bad)
      throw new HttpError(
        400,
        "BAD_REQUEST",
        `Invalid pool address: ${bad.slice(0, 12)}…`,
      );
    return comparePools(network, pools.slice(0, 10));
  });
}
