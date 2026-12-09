import { handle, HttpError } from "@/lib/api";
import { getUnderlyingDetail } from "@/lib/services/derivatives";
import { logInvestigation } from "@/lib/services/history";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/derivatives/[id]">,
) {
  return handle(async () => {
    const { id } = await ctx.params;
    if (!/^[a-z0-9-]{1,100}$/.test(id))
      throw new HttpError(400, "BAD_REQUEST", "Invalid asset id.");
    const d = await getUnderlyingDetail(id);
    if (!d)
      throw new HttpError(
        404,
        "NOT_FOUND",
        "No derivatives market data for this asset on CoinGecko.",
      );
    await logInvestigation(
      "derivatives",
      `${d.summary.name} derivatives`,
      `/perps/${id}`,
    );
    return d;
  });
}
