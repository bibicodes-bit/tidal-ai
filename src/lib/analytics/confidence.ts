import type { Confidence } from "../provenance";
import { clamp } from "./math";

/**
 * Confidence = quality of the EVIDENCE behind an observation. It is not a
 * probability that price will move in any direction.
 *
 * Inputs:
 *  - completeness: fraction of the required fields that were present (0..1)
 *  - sources: number of independent venues/pools contributing
 *  - agreement: fraction of venues agreeing with the aggregate signal (0..1), if measurable
 *  - freshnessMinutes: age of the newest underlying data point
 *  - margin: how far the signal exceeds its threshold (1 = exactly at threshold)
 */
export function scoreConfidence(input: {
  completeness: number;
  sources?: number;
  agreement?: number | null;
  freshnessMinutes?: number | null;
  margin?: number | null;
  notes?: string[];
  /** Data-quality penalties: each multiplies the score and is listed as a reason. */
  penalties?: { reason: string; factor: number }[];
}): Confidence {
  const reasons: string[] = [];
  let score = 0;

  const c = clamp(input.completeness, 0, 1);
  score += c * 0.35;
  reasons.push(
    c >= 0.999
      ? "All required fields were present"
      : `${Math.round(c * 100)}% of required fields were present`,
  );

  if (input.sources !== undefined) {
    const s = clamp(Math.log2(1 + input.sources) / Math.log2(1 + 8), 0, 1);
    score += s * 0.2;
    reasons.push(
      `${input.sources} independent venue${input.sources === 1 ? "" : "s"}/pool${input.sources === 1 ? "" : "s"} contributed`,
    );
  } else score += 0.1;

  if (input.agreement !== undefined && input.agreement !== null) {
    score += clamp(input.agreement, 0, 1) * 0.2;
    reasons.push(
      `${Math.round(input.agreement * 100)}% of venues agree with the aggregate signal`,
    );
  } else {
    score += 0.08;
    reasons.push("Cross-venue agreement could not be measured");
  }

  if (input.freshnessMinutes !== undefined && input.freshnessMinutes !== null) {
    const f =
      input.freshnessMinutes <= 10
        ? 1
        : input.freshnessMinutes <= 60
          ? 0.7
          : input.freshnessMinutes <= 360
            ? 0.4
            : 0.1;
    score += f * 0.15;
    reasons.push(
      `Newest data point is ${Math.round(input.freshnessMinutes)} min old`,
    );
  } else score += 0.07;

  if (input.margin !== undefined && input.margin !== null) {
    const m = clamp((input.margin - 1) / 2, 0, 1);
    score += m * 0.1;
    reasons.push(
      input.margin >= 2
        ? "Signal is well beyond its threshold"
        : "Signal is close to its threshold",
    );
  } else score += 0.05;

  if (input.notes) reasons.push(...input.notes);
  for (const pen of input.penalties ?? []) {
    score *= clamp(pen.factor, 0, 1);
    reasons.push(`Data-quality caveat: ${pen.reason}`);
  }
  const s = clamp(score, 0, 1);
  return {
    level: s >= 0.72 ? "high" : s >= 0.5 ? "medium" : "low",
    score: Math.round(s * 100) / 100,
    reasons,
  };
}
