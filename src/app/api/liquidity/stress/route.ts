import { handle } from "@/lib/api";
import { getLiquidityStressMonitor } from "@/lib/services/liquidity";

export async function GET() {
  return handle(() => getLiquidityStressMonitor());
}
