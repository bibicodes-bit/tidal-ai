import { handle } from "@/lib/api";
import { isAdmin } from "@/lib/admin";
import { llmStatus } from "@/lib/agent/provider";
import {
  analystIntervalMinutes,
  currentRun,
  latestBriefing,
  listBriefings,
} from "@/lib/agent/analyst";

/** Latest briefing, history, schedule and (while running) the live trace. */
export async function GET() {
  return handle(async () => {
    const [history, latest] = await Promise.all([
      listBriefings(20),
      latestBriefing(),
    ]);
    const every = analystIntervalMinutes();
    const live = currentRun();
    return {
      latest: latest ?? null,
      history,
      schedule: {
        intervalMinutes: every || null,
        nextRunAt:
          every && latest
            ? new Date(
                Date.parse(latest.createdAt) + every * 60_000,
              ).toISOString()
            : null,
      },
      live: live
        ? {
            startedAt: new Date(live.startedAt).toISOString(),
            trigger: live.trigger,
            steps: live.steps,
          }
        : null,
      aiEnabled: llmStatus().configured,
      canRun: await isAdmin(),
    };
  });
}
