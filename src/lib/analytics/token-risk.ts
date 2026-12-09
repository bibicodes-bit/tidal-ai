import { isNum } from "./math";

/**
 * Transparent token risk assessment. Each factor shows its input, the rule
 * applied, and whether data was available. There is deliberately NO single
 * "safe" verdict: passing checks only means no flag was raised by the
 * checks that CoinGecko provides.
 */

export type FactorStatus = "flag" | "caution" | "pass" | "unavailable";

export interface RiskFactor {
  id: string;
  label: string;
  status: FactorStatus;
  value: string;
  rule: string;
  why: string;
}

export interface TokenRiskInput {
  mintAuthority: string | null | undefined;
  freezeAuthority: string | null | undefined;
  isHoneypot: string | boolean | null | undefined;
  gtScore: number | null | undefined;
  gtVerified: boolean | null | undefined;
  top10Pct: number | null;
  holderCount: number | null;
  totalReserveUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  oldestPoolAgeHours: number | null;
  hasSocials: boolean | null;
}

/** CoinGecko returns "yes"/"no"/"unknown" strings for authorities & honeypot. */
function tri(v: string | boolean | null | undefined): "yes" | "no" | "unknown" {
  if (v === true) return "yes";
  if (v === false) return "no";
  if (typeof v !== "string") return "unknown";
  const s = v.toLowerCase();
  if (s === "yes" || s === "true") return "yes";
  if (s === "no" || s === "false") return "no";
  return "unknown";
}

export function assessTokenRisk(i: TokenRiskInput): {
  factors: RiskFactor[];
  flags: number;
  cautions: number;
  unavailable: number;
  summary: string;
} {
  const f: RiskFactor[] = [];

  const mint = tri(i.mintAuthority);
  f.push({
    id: "mint_authority",
    label: "Mint authority",
    status: mint === "yes" ? "flag" : mint === "no" ? "pass" : "unavailable",
    value:
      mint === "yes"
        ? "Active"
        : mint === "no"
          ? "Renounced / none"
          : "Not reported",
    rule: "Flag if a mint authority exists",
    why: "An active mint authority can create new tokens, diluting existing holders.",
  });

  const freeze = tri(i.freezeAuthority);
  f.push({
    id: "freeze_authority",
    label: "Freeze authority",
    status:
      freeze === "yes" ? "flag" : freeze === "no" ? "pass" : "unavailable",
    value:
      freeze === "yes" ? "Active" : freeze === "no" ? "None" : "Not reported",
    rule: "Flag if a freeze authority exists",
    why: "A freeze authority can stop specific wallets from transferring the token.",
  });

  const hp = tri(i.isHoneypot);
  f.push({
    id: "honeypot",
    label: "Honeypot check",
    status: hp === "yes" ? "flag" : hp === "no" ? "pass" : "unavailable",
    value:
      hp === "yes"
        ? "Flagged as honeypot"
        : hp === "no"
          ? "Not flagged"
          : "Unknown",
    rule: "Flag if CoinGecko marks the token as a honeypot",
    why: "Honeypot tokens can be bought but not sold.",
  });

  f.push({
    id: "top10",
    label: "Top-10 holder concentration",
    status: !isNum(i.top10Pct)
      ? "unavailable"
      : i.top10Pct >= 50
        ? "flag"
        : i.top10Pct >= 30
          ? "caution"
          : "pass",
    value: isNum(i.top10Pct)
      ? `${i.top10Pct.toFixed(1)}% of supply`
      : "Not reported",
    rule: "Flag ≥ 50%, caution ≥ 30% (top-10 wallets' share of supply)",
    why: "Concentrated supply means a few wallets can move price significantly. Some top holders may be exchanges, pools or locked contracts — check labels.",
  });

  f.push({
    id: "holders",
    label: "Holder count",
    status: !isNum(i.holderCount)
      ? "unavailable"
      : i.holderCount < 500
        ? "caution"
        : "pass",
    value: isNum(i.holderCount)
      ? i.holderCount.toLocaleString("en-US")
      : "Not reported",
    rule: "Caution if fewer than 500 holders",
    why: "Few holders usually means an early or thinly distributed token.",
  });

  const fdvToLiq =
    isNum(i.fdvUsd) && isNum(i.totalReserveUsd) && i.totalReserveUsd > 0
      ? i.fdvUsd / i.totalReserveUsd
      : null;
  f.push({
    id: "fdv_liquidity",
    label: "FDV vs pooled liquidity",
    status:
      fdvToLiq === null
        ? "unavailable"
        : fdvToLiq > 200
          ? "flag"
          : fdvToLiq > 50
            ? "caution"
            : "pass",
    value:
      fdvToLiq === null
        ? "Not computable"
        : `FDV is ${fdvToLiq.toFixed(0)}× pooled reserves`,
    rule: "Flag > 200×, caution > 50× (FDV ÷ total pool reserves)",
    why: "A high valuation backed by little liquidity can be difficult to exit at displayed prices.",
  });

  f.push({
    id: "liquidity",
    label: "Total pooled liquidity",
    status: !isNum(i.totalReserveUsd)
      ? "unavailable"
      : i.totalReserveUsd < 50_000
        ? "flag"
        : i.totalReserveUsd < 250_000
          ? "caution"
          : "pass",
    value: isNum(i.totalReserveUsd)
      ? `$${Math.round(i.totalReserveUsd).toLocaleString("en-US")}`
      : "Not reported",
    rule: "Flag < $50K, caution < $250K",
    why: "Low liquidity means trades move the price more (slippage).",
  });

  f.push({
    id: "age",
    label: "Pool age",
    status: !isNum(i.oldestPoolAgeHours)
      ? "unavailable"
      : i.oldestPoolAgeHours < 24
        ? "flag"
        : i.oldestPoolAgeHours < 24 * 7
          ? "caution"
          : "pass",
    value: isNum(i.oldestPoolAgeHours)
      ? i.oldestPoolAgeHours < 48
        ? `${i.oldestPoolAgeHours.toFixed(1)} hours`
        : `${(i.oldestPoolAgeHours / 24).toFixed(0)} days`
      : "Not reported",
    rule: "Flag < 24h, caution < 7 days (oldest listed pool)",
    why: "New tokens have little trading history and higher uncertainty.",
  });

  f.push({
    id: "gt_score",
    label: "GeckoTerminal score",
    status: !isNum(i.gtScore)
      ? "unavailable"
      : i.gtScore < 30
        ? "caution"
        : "pass",
    value: isNum(i.gtScore)
      ? `${i.gtScore.toFixed(0)} / 100${i.gtVerified ? " · verified info" : ""}`
      : "Not reported",
    rule: "Caution below 30",
    why: "CoinGecko's composite of pool, transaction, creation, info and holder sub-scores. It is not an audit.",
  });

  f.push({
    id: "socials",
    label: "Project links",
    status:
      i.hasSocials === null ? "unavailable" : i.hasSocials ? "pass" : "caution",
    value:
      i.hasSocials === null
        ? "Not reported"
        : i.hasSocials
          ? "Website/social links listed"
          : "No links listed",
    rule: "Caution if no website or social links are listed",
    why: "Missing project information makes independent verification harder.",
  });

  const flags = f.filter((x) => x.status === "flag").length;
  const cautions = f.filter((x) => x.status === "caution").length;
  const unavailable = f.filter((x) => x.status === "unavailable").length;
  const summary =
    flags > 0
      ? `${flags} risk flag${flags > 1 ? "s" : ""} and ${cautions} caution${cautions === 1 ? "" : "s"} raised by the available checks.`
      : cautions > 0
        ? `No hard flags, but ${cautions} caution${cautions === 1 ? "" : "s"} raised. This does not mean the token is safe.`
        : `No flags were raised by the ${f.length - unavailable} checks with available data. This does not mean the token is safe — these checks cannot detect every risk.`;
  return { factors: f, flags, cautions, unavailable, summary };
}
