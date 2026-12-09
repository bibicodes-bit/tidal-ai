import { handle, HttpError } from "@/lib/api";
import { researchCategory } from "@/lib/services/research";
import { logInvestigation } from "@/lib/services/history";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/research/category/[id]">,
) {
  return handle(async () => {
    const { id } = await ctx.params;
    if (!/^[a-z0-9-]{1,120}$/.test(id))
      throw new HttpError(400, "BAD_REQUEST", "Invalid category id.");
    const r = await researchCategory(id);
    if (!r)
      throw new HttpError(404, "NOT_FOUND", "Category not found on CoinGecko.");
    await logInvestigation(
      "sector",
      `${r.category.name} sector report`,
      `/research?category=${id}`,
    );
    return r;
  });
}
