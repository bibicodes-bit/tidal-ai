import type { NextRequest } from "next/server";
import { z } from "zod";
import { NETWORK_IDS } from "@/lib/services/onchain";
import { handle, HttpError } from "@/lib/api";
import { METRIC_LABELS } from "@/lib/services/monitor";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(120),
  kind: z.enum(["coin", "token", "pool", "category", "underlying"]),
  ref: z.string().min(1).max(120),
  network: z.enum(NETWORK_IDS).optional().nullable(),
  label: z.string().min(1).max(120),
  metric: z.enum([
    "price_change_24h",
    "price_change_1h",
    "price_above",
    "price_below",
    "oi_change_24h",
    "funding_rate",
    "pool_reserve_change",
    "volume_change",
    "pool_volume_to_reserve",
  ]),
  op: z.enum(["gt", "lt", "abs_gt"]),
  threshold: z.number().finite(),
  enabled: z.boolean().default(true),
  cooldownMinutes: z.number().int().min(5).max(10080).default(60),
});

export async function GET() {
  return handle(async () => ({
    rules: await getStore().listRules(await getOwner()),
    metrics: METRIC_LABELS,
  }));
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const b = Body.parse(await req.json());
    if (!METRIC_LABELS[b.metric].kinds.includes(b.kind))
      throw new HttpError(
        400,
        "BAD_REQUEST",
        `${METRIC_LABELS[b.metric].label} is not available for a ${b.kind}.`,
      );
    const owner = await getOwner();
    if (!b.id && (await getStore().listRules(owner)).length >= 50)
      throw new HttpError(400, "LIMIT", "Rule limit reached (50).");
    return {
      rule: await getStore().saveRule({
        ...b,
        owner,
        network: b.network ?? null,
      }),
    };
  });
}

export async function DELETE(req: NextRequest) {
  return handle(async () => {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) throw new HttpError(400, "BAD_REQUEST", "Missing id.");
    await getStore().deleteRule(await getOwner(), id);
    return { ok: true };
  });
}
