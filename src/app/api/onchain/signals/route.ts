import { handle } from "@/lib/api";
import { getSolanaPoolSignals } from "@/lib/services/onchain";

export async function GET() {
  return handle(() => getSolanaPoolSignals());
}
