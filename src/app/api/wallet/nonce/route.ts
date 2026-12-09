import type { NextRequest } from "next/server";
import { z } from "zod";
import { PublicKey } from "@solana/web3.js";
import { handle, HttpError } from "@/lib/api";
import { issueNonce } from "@/lib/session";

const Body = z.object({ address: z.string().min(32).max(44) });

export async function POST(req: NextRequest) {
  return handle(async () => {
    const { address } = Body.parse(await req.json());
    try {
      new PublicKey(address);
    } catch {
      throw new HttpError(400, "BAD_REQUEST", "Invalid Solana address.");
    }
    return issueNonce(address);
  });
}
