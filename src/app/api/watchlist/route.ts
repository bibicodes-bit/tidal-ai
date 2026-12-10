import type { NextRequest } from "next/server";
import { z } from "zod";
import { NETWORK_IDS } from "@/lib/services/onchain";
import { handle, HttpError } from "@/lib/api";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z.object({
  kind: z.enum(["coin", "token", "pool", "category", "underlying"]),
  ref: z.string().min(1).max(120),
  label: z.string().min(1).max(120),
  network: z.enum(NETWORK_IDS).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

export async function GET() {
  return handle(async () => ({
    items: await getStore().listWatchlist(await getOwner()),
  }));
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const b = Body.parse(await req.json());
    const owner = await getOwner();
    const items = await getStore().listWatchlist(owner);
    if (items.length >= 200)
      throw new HttpError(400, "LIMIT", "Watchlist limit reached (200 items).");
    return {
      item: await getStore().addWatchItem({
        owner,
        ...b,
        network: b.network ?? null,
        note: b.note ?? null,
      }),
    };
  });
}

export async function DELETE(req: NextRequest) {
  return handle(async () => {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) throw new HttpError(400, "BAD_REQUEST", "Missing id.");
    await getStore().removeWatchItem(await getOwner(), id);
    return { ok: true };
  });
}
