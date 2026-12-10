import type { NextRequest } from "next/server";
import { handle, num } from "@/lib/api";
import type { MegafilterParams } from "@/lib/coingecko/endpoints";
import { NETWORK_IDS } from "@/lib/services/onchain";
import { discoverPools } from "@/lib/services/onchain";

const NUMERIC = [
  "fdv_usd_min",
  "fdv_usd_max",
  "reserve_in_usd_min",
  "reserve_in_usd_max",
  "h24_volume_usd_min",
  "h24_volume_usd_max",
  "pool_created_hour_min",
  "pool_created_hour_max",
  "tx_count_min",
  "tx_count_max",
  "buys_min",
  "buys_max",
  "sells_min",
  "sells_max",
  "price_change_percentage_min",
  "price_change_percentage_max",
  "holder_count_min",
  "top_10_holders_percentage_max",
  "page",
] as const;
const DURATIONS = new Set(["5m", "1h", "6h", "24h"]);
const SORTS = new Set([
  "m5_trending",
  "h1_trending",
  "h6_trending",
  "h24_trending",
  "h24_tx_count_desc",
  "h24_volume_usd_desc",
  "h24_price_change_percentage_desc",
  "h24_price_change_percentage_asc",
  "h1_price_change_percentage_desc",
  "fdv_usd_desc",
  "fdv_usd_asc",
  "reserve_in_usd_desc",
  "reserve_in_usd_asc",
  "pool_created_at_desc",
]);
const CHECKS = new Set([
  "no_honeypot",
  "good_gt_score",
  "on_coingecko",
  "has_social",
]);
const NETWORKS = new Set<string>(NETWORK_IDS);

export async function GET(req: NextRequest) {
  return handle(() => {
    const sp = req.nextUrl.searchParams;
    const p: MegafilterParams = {};
    for (const k of NUMERIC) {
      const v = num(sp.get(k));
      if (v !== undefined) (p as Record<string, number>)[k] = v;
    }
    const net = sp.get("networks");
    p.networks = net && NETWORKS.has(net) ? net : "solana";
    const sort = sp.get("sort");
    if (sort && SORTS.has(sort)) p.sort = sort;
    for (const d of [
      "tx_count_duration",
      "buys_duration",
      "sells_duration",
      "price_change_percentage_duration",
    ] as const) {
      const v = sp.get(d);
      if (v && DURATIONS.has(v)) (p as Record<string, string>)[d] = v;
    }
    const checks = (sp.get("checks") ?? "")
      .split(",")
      .filter((c) => CHECKS.has(c));
    if (checks.length) p.checks = checks.join(",");
    if (sp.get("include_unknown_honeypot_tokens") === "true")
      p.include_unknown_honeypot_tokens = true;
    return discoverPools(p);
  });
}
