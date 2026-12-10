import type { NextRequest } from "next/server";
import { z } from "zod";
import { ask } from "@/lib/agent/ask";
import { isAdmin } from "@/lib/admin";
import { handle } from "@/lib/api";
import { logInvestigation } from "@/lib/services/history";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z.object({
  question: z.string().trim().min(3).max(600),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      }),
    )
    .max(12)
    .default([]),
  /** Overrides the saved preference for this request. */
  mode: z.enum(["deterministic", "ai", "both"]).optional(),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    const { question, history, mode } = Body.parse(await req.json());
    const prefs = await getStore()
      .getPrefs(await getOwner())
      .catch(() => null);
    const r = await ask(question, history, {
      experience: prefs?.experience ?? "beginner",
      mode: mode ?? prefs?.askMode ?? "ai",
      detailedErrors: await isAdmin(),
    });
    await logInvestigation(
      "assistant",
      question.slice(0, 80),
      `/ask?q=${encodeURIComponent(question.slice(0, 200))}`,
    );
    return r;
  });
}
