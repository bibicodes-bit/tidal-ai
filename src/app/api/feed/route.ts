import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { getIntelligenceFeed } from "@/lib/services/feed";

export async function GET(req: NextRequest) {
  return handle(() =>
    getIntelligenceFeed(req.nextUrl.searchParams.get("fresh") === "1"),
  );
}
