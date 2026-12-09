import type { NextRequest } from "next/server";
import { handle, num } from "@/lib/api";
import { getDerivativesOverview } from "@/lib/services/derivatives";

export async function GET(req: NextRequest) {
  return handle(() =>
    getDerivativesOverview(
      Math.min(num(req.nextUrl.searchParams.get("limit")) ?? 60, 150),
    ),
  );
}
