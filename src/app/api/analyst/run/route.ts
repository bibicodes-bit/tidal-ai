import { handle, HttpError } from "@/lib/api";
import { isAdmin } from "@/lib/admin";
import { AnalystBusyError, runAnalyst } from "@/lib/agent/analyst";
import { rateLimit } from "@/lib/rate-limit";

/** A run can take a minute or two (several model and data calls). */
export const maxDuration = 300;

/** Run the analyst now (admins only: each AI run costs model tokens). */
export async function POST() {
  return handle(async () => {
    if (!(await isAdmin()))
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Only admins can start the analyst manually.",
      );
    if (!rateLimit("analyst:manual", 1, 2 * 60_000).ok)
      throw new HttpError(
        429,
        "RATE_LIMITED",
        "The analyst ran very recently. Try again in a couple of minutes.",
      );
    try {
      return { briefing: await runAnalyst({ trigger: "manual" }) };
    } catch (e) {
      if (e instanceof AnalystBusyError)
        throw new HttpError(409, "BUSY", e.message);
      throw e;
    }
  });
}
