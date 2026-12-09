import type { NextRequest } from "next/server";
import { handle, HttpError } from "@/lib/api";
import { searchAll } from "@/lib/services/research";
import { isEvmAddress, isSolanaAddress } from "@/lib/services/onchain";

export async function GET(req: NextRequest) {
  return handle(async () => {
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    if (q.length < 2 || q.length > 100)
      throw new HttpError(
        400,
        "BAD_REQUEST",
        "Query must be 2–100 characters.",
      );
    const address = isSolanaAddress(q)
      ? { network: "solana", address: q }
      : isEvmAddress(q)
        ? { network: "eth", address: q }
        : null;
    const res = address ? { coins: [], categories: [] } : await searchAll(q);
    return { ...res, address };
  });
}
