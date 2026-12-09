import { handle } from "@/lib/api";
import { getExchanges } from "@/lib/services/derivatives";

export async function GET() {
  return handle(() => getExchanges());
}
