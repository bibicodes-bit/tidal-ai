import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle, HttpError } from "@/lib/api";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z.object({
  type: z.enum([
    "research",
    "founder",
    "token",
    "derivatives",
    "liquidity",
    "assistant",
  ]),
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(200),
  payload: z.unknown(),
});

export async function GET() {
  return handle(async () => ({
    reports: await getStore().listReports(await getOwner()),
  }));
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const b = Body.parse(await req.json());
    const size = JSON.stringify(b.payload ?? null).length;
    if (size > 2_000_000)
      throw new HttpError(413, "TOO_LARGE", "Report is too large to save.");
    return {
      report: await getStore().saveReport({
        owner: await getOwner(),
        type: b.type,
        title: b.title,
        subject: b.subject,
        payload: b.payload ?? null,
      }),
    };
  });
}
