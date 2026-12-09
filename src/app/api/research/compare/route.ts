import type { NextRequest } from "next/server";
import { handle, HttpError, num } from "@/lib/api";
import { compareAssets } from "@/lib/services/research";

export async function GET(req: NextRequest) {
  return handle(() => {
    const ids = (req.nextUrl.searchParams.get("ids") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[a-z0-9-]{1,100}$/.test(s));
    if (ids.length < 2)
      throw new HttpError(
        400,
        "BAD_REQUEST",
        "Choose at least two assets to compare.",
      );
    const days = num(req.nextUrl.searchParams.get("days")) ?? 90;
    return compareAssets(
      ids.slice(0, 6),
      [7, 30, 90, 180, 365].includes(days) ? days : 90,
    );
  });
}
