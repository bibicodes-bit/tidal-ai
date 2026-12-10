import { handle, HttpError } from "@/lib/api";
import { getBriefing } from "@/lib/agent/analyst";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/analyst/[id]">,
) {
  return handle(async () => {
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/i.test(id))
      throw new HttpError(400, "BAD_REQUEST", "Invalid briefing id.");
    const b = await getBriefing(id);
    if (!b) throw new HttpError(404, "NOT_FOUND", "Briefing not found.");
    return { briefing: b };
  });
}
