"use client";
import {
  Bell,
  Bookmark,
  Loader2,
  Plus,
  RadioTower,
  Trash2,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  Attribution,
  EmptyState,
  ErrorState,
  LoadingGrid,
  PageHeader,
  SectionTitle,
} from "@/components/tidal/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { Input, Label, Select } from "@/components/ui/input";
import { fmtDateTime, shortAddr, timeAgo } from "@/lib/format";
import { apiFetch, useApi } from "@/lib/use-api";

type Kind = "coin" | "token" | "pool" | "category" | "underlying";
interface WatchItem {
  id: string;
  kind: Kind;
  ref: string;
  network?: string | null;
  label: string;
  createdAt: string;
}
interface Rule {
  id: string;
  name: string;
  kind: Kind;
  ref: string;
  network?: string | null;
  label: string;
  metric: string;
  op: "gt" | "lt" | "abs_gt";
  threshold: number;
  enabled: boolean;
  cooldownMinutes: number;
  lastTriggeredAt?: string | null;
  lastCheckedAt?: string | null;
  lastValue?: number | null;
}
interface Alerts {
  alerts: {
    id: string;
    title: string;
    message: string;
    severity: string;
    triggeredAt: string;
    read: boolean;
    source: string;
    value: number | null;
    threshold: number;
  }[];
  unread: number;
  monitoring: {
    mode: "polling" | "cron" | "on_demand";
    intervalSeconds: number | null;
    description: string;
  };
}

const KIND_LABEL: Record<Kind, string> = {
  coin: "Coin",
  token: "Token",
  pool: "Pool",
  category: "Sector",
  underlying: "Perpetuals",
};
const OP_LABEL = {
  gt: "rises above",
  lt: "falls below",
  abs_gt: "moves more than ±",
};

function hrefFor(w: { kind: Kind; ref: string; network?: string | null }) {
  if (w.kind === "coin") return `/research?coin=${w.ref}`;
  if (w.kind === "underlying") return `/perps/${w.ref}`;
  if (w.kind === "token")
    return `/memecoins/token/${w.network ?? "solana"}/${w.ref}`;
  if (w.kind === "pool")
    return `/liquidity?tab=compare&network=${w.network ?? "solana"}&pools=${w.ref}`;
  return `/research?category=${w.ref}`;
}

function RuleForm({
  item,
  metrics,
  onSaved,
}: {
  item: WatchItem;
  metrics: Record<string, { label: string; unit: string; kinds: Kind[] }>;
  onSaved: () => void;
}) {
  const options = Object.entries(metrics).filter(([, v]) =>
    v.kinds.includes(item.kind),
  );
  const [metric, setMetric] = useState(options[0]?.[0] ?? "");
  const [op, setOp] = useState<"gt" | "lt" | "abs_gt">("abs_gt");
  const [threshold, setThreshold] = useState("");
  const [cooldown, setCooldown] = useState("60");
  const [busy, setBusy] = useState(false);
  if (!options.length)
    return (
      <p className="text-xs text-subtle">
        No monitorable metrics for this item type yet.
      </p>
    );
  const isPrice = metric === "price_above" || metric === "price_below";
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1.5fr_1fr_0.8fr_0.8fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const t = Number(threshold);
        if (!Number.isFinite(t))
          return toast.error("Enter a numeric threshold");
        setBusy(true);
        try {
          await apiFetch("/api/rules", {
            method: "POST",
            body: JSON.stringify({
              name: `${item.label}: ${metrics[metric].label}`,
              kind: item.kind,
              ref: item.ref,
              network: item.network ?? null,
              label: item.label,
              metric,
              op:
                metric === "price_above"
                  ? "gt"
                  : metric === "price_below"
                    ? "lt"
                    : op,
              threshold: t,
              enabled: true,
              cooldownMinutes: Number(cooldown),
            }),
          });
          toast.success("Monitoring rule created");
          setThreshold("");
          onSaved();
        } catch (err) {
          toast.error(
            (err as { message?: string }).message ?? "Could not save rule",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <Label>Metric</Label>
        <Select value={metric} onChange={(e) => setMetric(e.target.value)}>
          {options.map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label>Condition</Label>
        <Select
          value={isPrice ? (metric === "price_above" ? "gt" : "lt") : op}
          disabled={isPrice}
          onChange={(e) => setOp(e.target.value as typeof op)}
        >
          <option value="abs_gt">moves more than ±</option>
          <option value="gt">rises above</option>
          <option value="lt">falls below</option>
        </Select>
      </div>
      <div>
        <Label>Threshold ({metrics[metric]?.unit})</Label>
        <Input
          type="number"
          step="any"
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
          required
          placeholder="e.g. 10"
        />
      </div>
      <div>
        <Label>Cooldown</Label>
        <Select value={cooldown} onChange={(e) => setCooldown(e.target.value)}>
          <option value="15">15 min</option>
          <option value="60">1 hour</option>
          <option value="240">4 hours</option>
          <option value="1440">1 day</option>
        </Select>
      </div>
      <Button type="submit" variant="primary" disabled={busy}>
        <Plus /> Add rule
      </Button>
    </form>
  );
}

export function WatchlistClient() {
  const wl = useApi<{ items: WatchItem[] }>("/api/watchlist");
  const rules = useApi<{
    rules: Rule[];
    metrics: Record<string, { label: string; unit: string; kinds: Kind[] }>;
  }>("/api/rules");
  const alerts = useApi<Alerts>("/api/alerts", { refreshMs: 60_000 });
  const session = useApi<{ wallet: string | null; storage?: string }>(
    "/api/session",
  );
  const [open, setOpen] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const remove = async (id: string) => {
    await apiFetch(`/api/watchlist?id=${id}`, { method: "DELETE" }).catch(() =>
      toast.error("Could not remove item"),
    );
    void wl.refresh();
  };
  const deleteRule = async (id: string) => {
    await apiFetch(`/api/rules?id=${id}`, { method: "DELETE" }).catch(() =>
      toast.error("Could not delete rule"),
    );
    void rules.refresh();
  };
  const toggleRule = async (r: Rule) => {
    await apiFetch("/api/rules", {
      method: "POST",
      body: JSON.stringify({ ...r, enabled: !r.enabled }),
    }).catch(() => toast.error("Could not update rule"));
    void rules.refresh();
  };
  const checkNow = async () => {
    setChecking(true);
    try {
      const r = await apiFetch<{
        result: { checked: number; triggered: number; errors?: string[] };
      }>("/api/alerts", {
        method: "POST",
        body: JSON.stringify({ action: "check" }),
      });
      toast.success(
        `Checked ${r.result.checked} rule(s) — ${r.result.triggered} alert(s) triggered`,
      );
      void rules.refresh();
      void alerts.refresh();
    } catch (e) {
      toast.error((e as { message?: string }).message ?? "Check failed");
    } finally {
      setChecking(false);
    }
  };

  const mon = alerts.data?.monitoring;
  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Bookmark className="size-5" />}
        eyebrow="Account"
        title="Watchlist & monitoring"
        description="Track coins, tokens, pools, sectors and perpetual markets. Create custom rules and TIDAL will raise alerts when they trigger."
        actions={
          <Button
            variant="primary"
            onClick={() => void checkNow()}
            disabled={checking || !rules.data?.rules.length}
          >
            {checking ? <Loader2 className="animate-spin" /> : <RadioTower />}{" "}
            Check rules now
          </Button>
        }
      />

      {mon ? (
        <div
          className={cn(
            "mb-6 flex items-start gap-3 rounded-2xl border p-4 text-sm",
            mon.mode === "on_demand"
              ? "border-warn/25 bg-warn-soft"
              : "border-border bg-surface-2/50",
          )}
        >
          <RadioTower
            className={cn(
              "mt-0.5 size-4 shrink-0",
              mon.mode === "on_demand" ? "text-warn" : "text-highlight",
            )}
          />
          <div>
            <div className="font-medium">
              Monitoring mode:{" "}
              {mon.mode === "polling"
                ? "periodic polling"
                : mon.mode === "cron"
                  ? "scheduled polling (cron)"
                  : "on demand only"}
            </div>
            <p className="text-muted">
              {mon.description} Alerts reflect CoinGecko data at the time of
              each check, not a continuous live stream.
            </p>
          </div>
        </div>
      ) : null}

      {session.data ? (
        <p className="mb-4 flex items-center gap-2 text-xs text-muted">
          <Wallet className="size-3.5" />
          {session.data.wallet ? (
            <>
              Watchlist linked to wallet{" "}
              <span className="font-mono text-fg">
                {shortAddr(session.data.wallet, 5)}
              </span>
            </>
          ) : (
            <>
              Saved to this browser session.{" "}
              <Link href="/wallets" className="text-highlight hover:underline">
                Sign in with a wallet
              </Link>{" "}
              to link your watchlist to your wallet address.
            </>
          )}
          {session.data.storage ? (
            <span className="text-subtle">
              · storage: {session.data.storage}
            </span>
          ) : null}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <section>
            <SectionTitle>Watched items</SectionTitle>
            <ErrorState error={wl.error} onRetry={() => void wl.refresh()} />
            {wl.loading ? (
              <LoadingGrid rows={2} cols={1} />
            ) : !wl.data?.items.length ? (
              <EmptyState
                title="Your watchlist is empty"
                description="Use the Watch buttons on research reports, perp investigations and token reports to add items here."
              />
            ) : (
              <ul className="space-y-3">
                {wl.data.items.map((w) => (
                  <li
                    key={w.id}
                    className="rounded-2xl border border-border bg-surface/80 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone="accent">{KIND_LABEL[w.kind]}</Badge>
                        <Link
                          href={hrefFor(w)}
                          className="text-sm font-medium hover:text-highlight"
                        >
                          {w.label}
                        </Link>
                        {w.network ? (
                          <span className="text-xs text-subtle">
                            {w.network}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setOpen(open === w.id ? null : w.id)}
                        >
                          <Bell /> Add rule
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void remove(w.id)}
                          aria-label={`Remove ${w.label}`}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                    {open === w.id && rules.data ? (
                      <div className="mt-3 border-t border-border pt-3">
                        <RuleForm
                          item={w}
                          metrics={rules.data.metrics}
                          onSaved={() => void rules.refresh()}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <SectionTitle>Monitoring rules</SectionTitle>
            {!rules.data?.rules.length ? (
              <EmptyState
                title="No rules yet"
                description="Open “Add rule” on a watched item to define a condition, e.g. “SOL perpetual funding moves more than ±0.05%”."
              />
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-border">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
                    <tr>
                      <th className="px-4 py-3 font-medium">Rule</th>
                      <th className="px-3 py-3 font-medium">Last value</th>
                      <th className="px-3 py-3 font-medium">Last checked</th>
                      <th className="px-3 py-3 font-medium">Last triggered</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rules.data.rules.map((r) => (
                      <tr
                        key={r.id}
                        className={cn(
                          "bg-surface/40",
                          !r.enabled && "opacity-60",
                        )}
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{r.label}</div>
                          <div className="text-xs text-muted">
                            {rules.data!.metrics[r.metric]?.label ?? r.metric}{" "}
                            {OP_LABEL[r.op]} {r.threshold}
                          </div>
                        </td>
                        <td className="num px-3 py-2.5">
                          {r.lastValue ?? "—"}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted">
                          {r.lastCheckedAt ? timeAgo(r.lastCheckedAt) : "Never"}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted">
                          {r.lastTriggeredAt ? timeAgo(r.lastTriggeredAt) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void toggleRule(r)}
                          >
                            {r.enabled ? "Pause" : "Resume"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void deleteRule(r.id)}
                            aria-label="Delete rule"
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Alert history</CardTitle>
              <CardDescription>
                {alerts.data ? `${alerts.data.unread} unread` : ""}
              </CardDescription>
            </div>
            {alerts.data?.unread ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await apiFetch("/api/alerts", {
                    method: "POST",
                    body: JSON.stringify({ action: "read" }),
                  });
                  void alerts.refresh();
                }}
              >
                Mark all read
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {!alerts.data?.alerts.length ? (
              <p className="text-sm text-muted">
                No alerts have been triggered.
              </p>
            ) : (
              <ul className="space-y-3">
                {alerts.data.alerts.map((a) => (
                  <li
                    key={a.id}
                    className={cn(
                      "rounded-xl border p-3",
                      a.read
                        ? "border-border"
                        : "border-highlight/40 bg-highlight-soft/40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        tone={
                          a.severity === "high"
                            ? "neg"
                            : a.severity === "medium"
                              ? "warn"
                              : "info"
                        }
                      >
                        {a.severity}
                      </Badge>
                      <span
                        className="text-[11px] text-subtle"
                        title={fmtDateTime(a.triggeredAt)}
                      >
                        {timeAgo(a.triggeredAt)}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium">{a.title}</div>
                    <div className="text-xs text-muted">{a.message}</div>
                    <div className="mt-1 text-[10px] text-subtle">
                      Source: {a.source}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <Attribution className="mt-8" />
    </div>
  );
}
