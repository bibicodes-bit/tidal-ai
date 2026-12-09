import { handle, HttpError } from "@/lib/api";
import { researchCoin } from "@/lib/services/research";
import { logInvestigation } from "@/lib/services/history";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/research/coin/[id]">,
) {
  return handle(async () => {
    const { id } = await ctx.params;
    if (!/^[a-z0-9-]{1,100}$/.test(id))
      throw new HttpError(400, "BAD_REQUEST", "Invalid coin id.");
    const r = await researchCoin(id);
    await logInvestigation(
      "research",
      `${r.coin.name} research`,
      `/research?coin=${id}`,
    );
    return r;
  });
}
