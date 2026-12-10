import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { AnalystBusyError, analystDue, runAnalyst } from "@/lib/agent/analyst";
import { requireCronAuth } from "@/lib/cron-auth";

/** A run can take a minute or two (several model and data calls). */
export const maxDuration = 300;

/** Scheduled analyst run: does nothing unless a run is due. */
export async function GET(req: NextRequest) {
  return handle(async () => {
    requireCronAuth(req.headers);
    if (!(await analystDue())) return { ran: false, reason: "not due" };
    try {
      const b = await runAnalyst({ trigger: "schedule" });
      return { ran: true, id: b.id, mode: b.mode, findings: b.findings.length };
    } catch (e) {
      if (e instanceof AnalystBusyError) return { ran: false, reason: "busy" };
      throw e;
    }
  });
}
