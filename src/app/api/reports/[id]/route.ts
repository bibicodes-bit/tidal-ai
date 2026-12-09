import { handle, HttpError } from "@/lib/api";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/reports/[id]">,
) {
  return handle(async () => {
    const { id } = await ctx.params;
    const r = await getStore().getReport(await getOwner(), id);
    if (!r) throw new HttpError(404, "NOT_FOUND", "Report not found.");
    return { report: r };
  });
}

export async function DELETE(
  _req: Request,
  ctx: RouteContext<"/api/reports/[id]">,
) {
  return handle(async () => {
    const { id } = await ctx.params;
    await getStore().deleteReport(await getOwner(), id);
    return { ok: true };
  });
}
