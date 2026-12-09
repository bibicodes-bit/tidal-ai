import { handle, HttpError } from "@/lib/api";
import { getCexLiquidity } from "@/lib/services/liquidity";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/liquidity/cex/[coin]">,
) {
  return handle(async () => {
    const { coin } = await ctx.params;
    if (!/^[a-z0-9-]{1,100}$/.test(coin))
      throw new HttpError(400, "BAD_REQUEST", "Invalid coin id.");
    return getCexLiquidity(coin);
  });
}
