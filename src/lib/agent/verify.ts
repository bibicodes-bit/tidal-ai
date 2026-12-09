/**
 * Fabrication guard: every number in an AI-written answer must match a
 * number present in the tool outputs (allowing for display rounding and
 * K/M/B/T suffixes). Anything that does not match is reported so the UI
 * can flag it. Pure and deterministic — unit tested.
 */
const SUFFIX: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  mn: 1e6,
  million: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
  t: 1e12,
  tn: 1e12,
  trillion: 1e12,
};

export interface Figure {
  text: string;
  value: number;
}

export function extractFigures(text: string): Figure[] {
  const out: Figure[] = [];
  const re =
    /(?<![A-Za-z0-9.])[-+−]?\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s?(k|m|mn|b|bn|t|tn|thousand|million|billion|trillion)?(?![A-Za-z0-9])\s?(%|pp|x|×)?/gi;
  for (const match of text.matchAll(re)) {
    const [full, int, dec = "", suf] = match;
    let v = Number(int.replace(/,/g, "") + dec);
    if (!Number.isFinite(v)) continue;
    if (suf) v *= SUFFIX[suf.toLowerCase()] ?? 1;
    const neg = /^[-−]/.test(full.trim());
    out.push({ text: full.trim(), value: neg ? -v : v });
  }
  return out;
}

function collectNumbers(x: unknown, acc: number[] = [], depth = 0): number[] {
  if (depth > 12) return acc;
  if (typeof x === "number" && Number.isFinite(x)) acc.push(x);
  else if (typeof x === "string") {
    const n = Number(x);
    if (x.trim() !== "" && Number.isFinite(n)) acc.push(n);
  } else if (Array.isArray(x))
    for (const v of x) collectNumbers(v, acc, depth + 1);
  else if (x && typeof x === "object")
    for (const v of Object.values(x)) collectNumbers(v, acc, depth + 1);
  return acc;
}

/** Trivial numbers that need no evidence (list ordinals, common periods, small integers). */
function isTrivial(f: Figure) {
  const a = Math.abs(f.value);
  if (/%|pp/.test(f.text)) return false;
  if (Number.isInteger(a) && a <= 10) return true;
  return (
    [24, 30, 50, 90, 100, 365, 1000].includes(a) ||
    (a >= 2009 && a <= 2100 && Number.isInteger(a))
  );
}

function matches(target: number, pool: number[]) {
  const t = Math.abs(target);
  return pool.some((p) => {
    const a = Math.abs(p);
    if (a === t) return true;
    const tol = Math.max(
      t * 0.015,
      0.0051 * (t < 1 ? 1 : 0),
      significantRounding(t),
    );
    if (Math.abs(a - t) <= tol) return true;
    // ratios shown as percentages and vice versa
    if (Math.abs(a * 100 - t) <= Math.max(t * 0.015, 0.051)) return true;
    return false;
  });
}

function significantRounding(t: number) {
  // A figure written as "38.2B" could come from 38.249e9: allow half a unit of the last shown digit.
  if (t === 0) return 0.005;
  const mag = Math.floor(Math.log10(t));
  return 0.5 * 10 ** (mag - 2);
}

export function findUnverifiedFigures(
  text: string,
  toolData: unknown[],
): string[] {
  const pool = collectNumbers(toolData);
  const bad = new Set<string>();
  for (const f of extractFigures(text)) {
    if (isTrivial(f)) continue;
    if (!matches(f.value, pool)) bad.add(f.text);
  }
  return [...bad];
}
