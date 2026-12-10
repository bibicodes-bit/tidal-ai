import type { NextRequest } from "next/server";
import { z } from "zod";
import { NETWORK_IDS } from "@/lib/services/onchain";
import { handle } from "@/lib/api";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z.object({
  experience: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  showExplanations: z.boolean().optional(),
  defaultNetwork: z.enum(NETWORK_IDS).optional(),
  onboarded: z.boolean().optional(),
  askMode: z.enum(["deterministic", "ai", "both"]).optional(),
});

export async function GET() {
  return handle(async () => ({
    prefs: await getStore().getPrefs(await getOwner()),
  }));
}

export async function POST(req: NextRequest) {
  return handle(async () => ({
    prefs: await getStore().savePrefs(
      await getOwner(),
      Body.parse(await req.json()),
    ),
  }));
}
