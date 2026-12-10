import "server-only";
import {
  getMarkets,
  getUnderlyings,
  onchainToken,
  poolsMulti,
} from "../coingecko/endpoints";
import { normalisePool, type IncludedToken } from "../analytics/onchain";
import { isNum, pctChange } from "../analytics/math";
import {
  getStore,
  type AlertRecord,
  type MonitorRule,
  type RuleMetric,
} from "../store";

/**
 * Monitoring engine — PERIODIC POLLING, not live streaming.
 * Each run fetches the current value for every enabled rule (batched by
 * data source), compares it with the rule's threshold and records an alert
 * when it triggers (respecting the rule's cooldown).
 *
 * Triggered by:
 *  - instrumentation.ts in long-running Node servers (TIDAL_MONITOR_INTERVAL_SECONDS)
 *  - GET /api/cron/monitor (Vercel Cron or any external scheduler, protected by CRON_SECRET)
 */

export const METRIC_LABELS: Record<
  RuleMetric,
  { label: string; unit: string; kinds: MonitorRule["kind"][] }
> = {
  price_change_24h: {
    label: "Price change 24h (%)",
    unit: "%",
    kinds: ["coin", "token", "pool", "underlying"],
  },
  price_change_1h: {
    label: "Price change 1h (%)",
    unit: "%",
    kinds: ["coin", "pool"],
  },
  price_above: {
    label: "Price above (USD)",
    unit: "$",
    kinds: ["coin", "token", "underlying"],
  },
  price_below: {
    label: "Price below (USD)",
    unit: "$",
    kinds: ["coin", "token", "underlying"],
  },
  oi_change_24h: {
    label: "Open interest change 24h (%)",
    unit: "%",
    kinds: ["underlying"],
  },
  funding_rate: {
    label: "Funding rate (% per interval)",
    unit: "%",
    kinds: ["underlying"],
  },
  pool_reserve_change: {
    label: "Pool liquidity change since last check (%)",
    unit: "%",
    kinds: ["pool"],
  },
  volume_change: {
    label: "24h volume change since last check (%)",
    unit: "%",
    kinds: ["coin", "token", "pool"],
  },
  pool_volume_to_reserve: {
    label: "Pool volume / liquidity (×)",
    unit: "×",
    kinds: ["pool"],
  },
};

type Snapshot = {
  price: number | null;
  change24h: number | null;
  change1h: number | null;
  volume: number | null;
  reserve: number | null;
  oiChange: number | null;
  funding: number | null;
  volToReserve: number | null;
  source: string;
};

/** Snapshot key. Onchain kinds default to Solana; EVM addresses are case-insensitive. */
export function snapshotKey(r: Pick<MonitorRule, "kind" | "ref" | "network">) {
  const onchain = r.kind === "pool" || r.kind === "token";
  const net = onchain ? (r.network ?? "solana") : "";
  const ref = onchain && net !== "solana" ? r.ref.toLowerCase() : r.ref;
  return `${r.kind}|${net}|${ref}`;
}

async function collect(
  rules: MonitorRule[],
  errors: string[],
): Promise<Map<string, Snapshot>> {
  const out = new Map<string, Snapshot>();
  const key = snapshotKey;
  const section = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      errors.push(
        `${name}: ${e instanceof Error ? e.message : "data unavailable"}`,
      );
    }
  };

  const coins = [
    ...new Set(rules.filter((r) => r.kind === "coin").map((r) => r.ref)),
  ];
  if (coins.length)
    await section("coins", async () => {
      const m = await getMarkets({
        ids: coins,
        perPage: 250,
        priceChange: "1h,24h",
      });
      for (const c of m.data)
        out.set(key({ kind: "coin", ref: c.id, network: null }), {
          price: c.current_price ?? null,
          change24h:
            c.price_change_percentage_24h_in_currency ??
            c.price_change_percentage_24h ??
            null,
          change1h: c.price_change_percentage_1h_in_currency ?? null,
          volume: c.total_volume ?? null,
          reserve: null,
          oiChange: null,
          funding: null,
          volToReserve: null,
          source: `CoinGecko /coins/markets @ ${m.meta.retrievedAt}`,
        });
    });

  if (rules.some((r) => r.kind === "underlying"))
    await section("derivatives", async () => {
      const u = await getUnderlyings(3);
      for (const x of u.data)
        out.set(key({ kind: "underlying", ref: x.id, network: null }), {
          price: x.current_price ?? null,
          change24h: x.price_change_percentage_24h ?? null,
          change1h: null,
          volume: x.total_volume ?? null,
          reserve: null,
          oiChange: x.open_interest_change_percentage_24h ?? null,
          funding: x.funding_rate ?? null,
          volToReserve: null,
          source: `CoinGecko /derivatives/underlyings @ ${u.meta.retrievedAt}`,
        });
    });

  const poolsByNet = new Map<string, string[]>();
  for (const r of rules.filter((r) => r.kind === "pool"))
    poolsByNet.set(r.network ?? "solana", [
      ...(poolsByNet.get(r.network ?? "solana") ?? []),
      r.ref,
    ]);
  for (const [net, addrs] of poolsByNet)
    await section(`pools (${net})`, async () => {
      const uniq = [...new Set(addrs)];
      for (let i = 0; i < uniq.length; i += 10) {
        const res = await poolsMulti(net, uniq.slice(i, i + 10));
        for (const p of res.data.data) {
          const row = normalisePool(
            p,
            (res.data.included ?? []) as IncludedToken[],
          );
          out.set(key({ kind: "pool", ref: row.address, network: net }), {
            price: row.priceUsd,
            change24h: row.priceChange.h24,
            change1h: row.priceChange.h1,
            volume: row.volume.h24,
            reserve: row.reserveUsd,
            oiChange: null,
            funding: null,
            volToReserve: row.volumeToReserve,
            source: `CoinGecko /onchain/networks/${net}/pools/multi @ ${res.meta.retrievedAt}`,
          });
        }
      }
    });

  for (const r of rules.filter((r) => r.kind === "token")) {
    const net = r.network ?? "solana";
    const t = await onchainToken(net, r.ref).catch(() => null);
    if (!t) continue;
    const a = t.data.data.attributes;
    out.set(key({ ...r, network: net }), {
      price: Number(a.price_usd) || null,
      change24h: null,
      change1h: null,
      volume: Number(a.volume_usd?.h24) || null,
      reserve: Number(a.total_reserve_in_usd) || null,
      oiChange: null,
      funding: null,
      volToReserve: null,
      source: `CoinGecko /onchain/networks/${net}/tokens/{address} @ ${t.meta.retrievedAt}`,
    });
  }
  return out;
}

function valueFor(rule: MonitorRule, s: Snapshot): number | null {
  switch (rule.metric) {
    case "price_change_24h":
      return s.change24h;
    case "price_change_1h":
      return s.change1h;
    case "price_above":
    case "price_below":
      return s.price;
    case "oi_change_24h":
      return s.oiChange;
    case "funding_rate":
      return s.funding;
    case "pool_volume_to_reserve":
      return s.volToReserve;
    case "pool_reserve_change":
      return s.reserve; // compared against previous check below
    case "volume_change":
      return s.volume; // compared against previous check below
  }
}

export function triggers(
  op: MonitorRule["op"],
  value: number,
  threshold: number,
) {
  if (op === "gt") return value > threshold;
  if (op === "lt") return value < threshold;
  return Math.abs(value) > Math.abs(threshold);
}

export async function runMonitor(opts: { owner?: string } = {}) {
  const store = getStore();
  const rules = (await store.listRules(opts.owner)).filter((r) => r.enabled);
  if (!rules.length)
    return { checked: 0, triggered: 0, errors: [] as string[] };
  const errors: string[] = [];
  let snaps = new Map<string, Snapshot>();
  try {
    snaps = await collect(rules, errors);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "collect failed");
  }
  let triggered = 0;
  const now = new Date().toISOString();
  for (const rule of rules) {
    const s = snaps.get(snapshotKey(rule));
    if (!s) {
      errors.push(`No data for ${rule.label}`);
      continue;
    }
    const raw = valueFor(rule, s);
    // Change-based metrics compare with the value stored at the previous check.
    const isDelta =
      rule.metric === "pool_reserve_change" || rule.metric === "volume_change";
    const value = isDelta ? pctChange(rule.lastValue ?? null, raw) : raw;
    await store.updateRuleState(rule.id, {
      lastCheckedAt: now,
      lastValue: isDelta ? raw : value,
    });
    if (!isNum(value)) continue;
    const threshold =
      rule.metric === "price_below" ? rule.threshold : rule.threshold;
    const op =
      rule.metric === "price_above"
        ? "gt"
        : rule.metric === "price_below"
          ? "lt"
          : rule.op;
    if (!triggers(op, value, threshold)) continue;
    if (
      rule.lastTriggeredAt &&
      Date.now() - Date.parse(rule.lastTriggeredAt) <
        rule.cooldownMinutes * 60_000
    )
      continue;
    // Atomic claim: if a concurrent run (cron + "Check now", or another
    // instance) already alerted within the cooldown, skip.
    if (!(await store.claimTrigger(rule.id, now, rule.cooldownMinutes)))
      continue;
    const meta = METRIC_LABELS[rule.metric];
    const text = describeAlert(rule.metric, op, value, threshold, isDelta);
    await store.saveAlert({
      owner: rule.owner,
      ruleId: rule.id,
      title: `${rule.label}: ${text.title}`,
      message: text.message,
      value,
      threshold,
      severity: alertSeverity(meta.unit, op, value, threshold),
      source: s.source,
      triggeredAt: now,
      read: false,
    });
    triggered++;
  }
  return { checked: rules.length, triggered, errors };
}

const fmtVal = (v: number, unit: string) =>
  unit === "$"
    ? `$${v.toLocaleString("en-US", { maximumSignificantDigits: 8 })}`
    : `${Number(v.toFixed(Math.abs(v) < 1 ? 4 : 2))}${unit === "%" ? "%" : unit}`;

/** Human-readable alert text. Pure function, exported for tests. */
export function describeAlert(
  metric: RuleMetric,
  op: MonitorRule["op"],
  value: number,
  threshold: number,
  isDelta: boolean,
) {
  const meta = METRIC_LABELS[metric];
  const name = meta.label.replace(/ \([^)]*\)$/, "");
  const cond =
    op === "abs_gt"
      ? `moved more than ±${fmtVal(threshold, meta.unit)}`
      : `${op === "gt" ? "rose above" : "fell below"} ${fmtVal(threshold, meta.unit)}`;
  const subject =
    metric === "price_above" || metric === "price_below" ? "Price" : name;
  return {
    title: `${subject} ${cond}`,
    message: `${subject} is ${fmtVal(value, meta.unit)}; your rule triggers when it ${cond.replace("moved", "moves").replace("rose", "rises").replace("fell", "falls")}.${isDelta ? " Change is measured against the value at the previous check." : ""}`,
  };
}

/** Severity reflects how far past the threshold the value is (not market significance). */
export function alertSeverity(
  unit: string,
  op: MonitorRule["op"],
  value: number,
  threshold: number,
): AlertRecord["severity"] {
  if (unit === "$") {
    const excess =
      threshold === 0 ? 0 : Math.abs(value - threshold) / Math.abs(threshold);
    return excess > 0.1 ? "high" : excess > 0.02 ? "medium" : "low";
  }
  const ratio =
    threshold === 0 ? Infinity : Math.abs(value) / Math.abs(threshold);
  return ratio >= 2 ? "high" : ratio >= 1.25 ? "medium" : "low";
}
