import { handle } from "@/lib/api";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";

export async function GET() {
  return handle(async () => ({
    investigations: await getStore().listInvestigations(await getOwner(), 30),
  }));
}
