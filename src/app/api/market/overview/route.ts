import { handle } from "@/lib/api";
import { getMarketOverview } from "@/lib/services/market";

export async function GET() {
  return handle(() => getMarketOverview());
}
