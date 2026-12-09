import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { completeWalletLogin } from "@/lib/session";

const Body = z.object({
  address: z.string().min(32).max(44),
  signature: z.string().min(40).max(200),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    const { address, signature } = Body.parse(await req.json());
    const r = await completeWalletLogin(address, signature);
    if (!r.ok) throw new HttpError(401, "UNAUTHORIZED", r.error);
    return { ok: true, wallet: address };
  });
}
