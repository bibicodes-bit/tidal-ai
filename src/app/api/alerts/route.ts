import type { NextRequest } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/api";
import { runMonitor } from "@/lib/services/monitor";
import { getOwner } from "@/lib/session";
import { getStore } from "@/lib/store";
import { monitoringStatus } from "@/lib/monitoring-status";

export async function GET() {
  return handle(async () => {
    const alerts = await getStore().listAlerts(await getOwner(), 50);
    return {
      alerts,
      unread: alerts.filter((a) => !a.read).length,
      monitoring: monitoringStatus(),
    };
  });
}

const Body = z.object({ action: z.enum(["read", "check"]) });

export async function POST(req: NextRequest) {
  return handle(async () => {
    const { action } = Body.parse(await req.json());
    const owner = await getOwner();
    if (action === "read") {
      await getStore().markAlertsRead(owner);
      return { ok: true };
    }
    // On-demand check of this user's rules (same engine as the scheduler).
    return { ok: true, result: await runMonitor({ owner }) };
  });
}
