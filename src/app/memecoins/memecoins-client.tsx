"use client";
import { Rocket, Search, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ObservationCard } from "@/components/tidal/observation-card";
import { PoolTable, type PoolRowView } from "@/components/tidal/pool-table";
import {
  Attribution,
  EmptyState,
  ErrorState,
  Freshness,
  InfoTip,
  LoadingGrid,
  PageHeader,
  SectionTitle,
  SourceInspector,
} from "@/components/tidal/primitives";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { poolHealth } from "@/lib/analytics/onchain";
import type { Observation, Source } from "@/lib/provenance";
import { useApi } from "@/lib/use-api";
import { usePrefs } from "@/components/layout/prefs-context";

const NETWORKS = [
  { id: "solana", label: "Solana" },
  { id: "eth", label: "Ethereum" },
  { id: "base", label: "Base" },
  { id: "bsc", label: "BNB Chain" },
  { id: "arbitrum", label: "Arbitrum" },
];

interface Filters {
  networks: string;
  sort: string;
  reserve_in_usd_min: string;
  reserve_in_usd_max: string;
  h24_volume_usd_min: string;
  fdv_usd_min: string;
  fdv_usd_max: string;
  pool_created_hour_max: string;
  tx_count_min: string;
  holder_count_min: string;
  top_10_holders_percentage_max: string;
  checks: string[];
}

const DEFAULTS: Filters = {
  networks: "solana",
  sort: "h24_volume_usd_desc",
  reserve_in_usd_min: "10000",
  reserve_in_usd_max: "",
  h24_volume_usd_min: "50000",
  fdv_usd_min: "",
  fdv_usd_max: "",
  pool_created_hour_max: "",
  tx_count_min: "",
  holder_count_min: "",
  top_10_holders_percentage_max: "",
  checks: [],
};

function toQuery(f: Filters) {
  const sp = new URLSearchParams();
  // CoinGecko: the no_honeypot check is not supported for Solana.
  if (f.networks === "solana")
    f = { ...f, checks: f.checks.filter((c) => c !== "no_honeypot") };
  for (const [k, v] of Object.entries(f)) {
    if (k === "checks") {
      if ((v as string[]).length) sp.set("checks", (v as string[]).join(","));
    } else if (v !== "") sp.set(k, String(v));
  }
  if (f.tx_count_min) sp.set("tx_count_duration", "24h");
  return sp.toString();
}

function withHealth(p: PoolRowView): PoolRowView {
  return {
    ...p,
    health:
      p.health ?? poolHealth(p as unknown as Parameters<typeof poolHealth>[0]),
  };
}

function AddressSearch() {
  const router = useRouter();
  const { prefs } = usePrefs();
  const [network, setNetwork] = useState(prefs.defaultNetwork);
  const [addr, setAddr] = useState("");
  const valid =
    network === "solana"
      ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr.trim())
      : /^0x[a-fA-F0-9]{40}$/.test(addr.trim());
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push(`/memecoins/token/${network}/${addr.trim()}`);
      }}
    >
      <Select
        value={network}
        onChange={(e) => setNetwork(e.target.value)}
        className="sm:w-36"
        aria-label="Network"
      >
        {NETWORKS.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
          </option>
        ))}
      </Select>
      <Input
        value={addr}
        onChange={(e) => setAddr(e.target.value)}
        placeholder={
          network === "solana"
            ? "Paste a Solana token mint address…"
            : "Paste a 0x… token contract address"
        }
        aria-label="Token contract address"
        className="font-mono text-xs"
      />
      <Button type="submit" variant="primary" disabled={!valid}>
        <Search /> Investigate
      </Button>
    </form>
  );
}

function NumField({
  label,
  value,
  onChange,
  placeholder,
  term,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  term?: string;
}) {
  return (
    <div>
      <Label className="flex items-center gap-1">
        {label} {term ? <InfoTip term={term} /> : null}
      </Label>
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Any"}
      />
    </div>
  );
}

function Discover() {
  const { prefs } = usePrefs();
  const initial = { ...DEFAULTS, networks: prefs.defaultNetwork };
  const [draft, setDraft] = useState<Filters>(initial);
  const [applied, setApplied] = useState<Filters>(initial);
  const url = useMemo(
    () => `/api/onchain/discover?${toQuery(applied)}`,
    [applied],
  );
  const { data, error, loading, refresh, refreshing } = useApi<{
    pools: PoolRowView[];
    source: Source;
  }>(url);
  const set = (k: keyof Filters) => (v: string) =>
    setDraft((d) => ({ ...d, [k]: v }));
  const toggleCheck = (c: string) =>
    setDraft((d) => ({
      ...d,
      checks: d.checks.includes(c)
        ? d.checks.filter((x) => x !== c)
        : [...d.checks, c],
    }));

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setApplied(draft);
            }}
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-medium">
              <SlidersHorizontal className="size-4 text-highlight" /> Discovery
              filters
              <span className="text-xs font-normal text-subtle">
                — powered by CoinGecko&apos;s onchain pool megafilter
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
              <div>
                <Label>Network</Label>
                <Select
                  value={draft.networks}
                  onChange={(e) => set("networks")(e.target.value)}
                >
                  {NETWORKS.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Sort by</Label>
                <Select
                  value={draft.sort}
                  onChange={(e) => set("sort")(e.target.value)}
                >
                  <option value="h24_volume_usd_desc">24h volume</option>
                  <option value="h24_trending">Trending (24h)</option>
                  <option value="h1_trending">Trending (1h)</option>
                  <option value="h24_tx_count_desc">24h transactions</option>
                  <option value="h24_price_change_percentage_desc">
                    24h price change ↓
                  </option>
                  <option value="reserve_in_usd_desc">Liquidity</option>
                  <option value="pool_created_at_desc">Newest</option>
                  <option value="fdv_usd_desc">FDV</option>
                </Select>
              </div>
              <NumField
                label="Min liquidity ($)"
                value={draft.reserve_in_usd_min}
                onChange={set("reserve_in_usd_min")}
                term="reserves"
              />
              <NumField
                label="Max liquidity ($)"
                value={draft.reserve_in_usd_max}
                onChange={set("reserve_in_usd_max")}
              />
              <NumField
                label="Min 24h volume ($)"
                value={draft.h24_volume_usd_min}
                onChange={set("h24_volume_usd_min")}
                term="volume"
              />
              <NumField
                label="Min 24h transactions"
                value={draft.tx_count_min}
                onChange={set("tx_count_min")}
              />
              <NumField
                label="Min FDV ($)"
                value={draft.fdv_usd_min}
                onChange={set("fdv_usd_min")}
                term="fdv"
              />
              <NumField
                label="Max FDV ($)"
                value={draft.fdv_usd_max}
                onChange={set("fdv_usd_max")}
              />
              <NumField
                label="Max pool age (hours)"
                value={draft.pool_created_hour_max}
                onChange={set("pool_created_hour_max")}
              />
              <NumField
                label="Min holders"
                value={draft.holder_count_min}
                onChange={set("holder_count_min")}
                term="holders"
              />
              <NumField
                label="Max top-10 holder %"
                value={draft.top_10_holders_percentage_max}
                onChange={set("top_10_holders_percentage_max")}
                term="top10"
              />
            </div>
            <fieldset className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <legend className="mb-1 text-xs font-medium text-muted">
                CoinGecko checks (optional)
              </legend>
              {[
                ["no_honeypot", "No honeypot detected"],
                ["good_gt_score", "Good GeckoTerminal score"],
                ["on_coingecko", "Listed on CoinGecko"],
                ["has_social", "Has social links"],
              ].map(([id, label]) => (
                <label
                  key={id}
                  className="flex items-center gap-2 text-muted"
                  title={
                    id === "no_honeypot" && draft.networks === "solana"
                      ? "CoinGecko does not support the honeypot check for Solana"
                      : undefined
                  }
                >
                  <input
                    type="checkbox"
                    disabled={
                      id === "no_honeypot" && draft.networks === "solana"
                    }
                    checked={
                      draft.checks.includes(id) &&
                      !(id === "no_honeypot" && draft.networks === "solana")
                    }
                    onChange={() => toggleCheck(id)}
                    className="size-4 accent-highlight disabled:opacity-40"
                  />
                  {label}
                  {id === "no_honeypot" && draft.networks === "solana" ? (
                    <span className="text-[11px] text-subtle">
                      (not supported on Solana)
                    </span>
                  ) : null}
                </label>
              ))}
            </fieldset>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary">
                Apply filters
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(DEFAULTS);
                  setApplied(DEFAULTS);
                }}
              >
                Reset
              </Button>
              <span className="ml-auto">
                <Freshness
                  at={data?.source.retrievedAt}
                  onRefresh={() => void refresh()}
                  refreshing={refreshing}
                />
              </span>
            </div>
            <p className="mt-3 text-[11px] text-subtle">
              Passing CoinGecko checks reduces specific risks only. No filter
              combination can show that a token is safe.
            </p>
          </form>
        </CardContent>
      </Card>

      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? (
        <LoadingGrid rows={2} cols={1} />
      ) : data && data.pools.length === 0 ? (
        <EmptyState
          title="No pools match these filters"
          description="Strict combinations (for example several checks together) can legitimately return nothing. Try relaxing one filter."
        />
      ) : data ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">
              {data.pools.length} pools
            </span>
            <SourceInspector
              sources={[data.source]}
              methodology="Pools returned by /onchain/pools/megafilter for the filters above. Liquidity health and volume/reserve ratios are computed by TIDAL."
            />
          </div>
          <PoolTable pools={data.pools.map(withHealth)} />
        </>
      ) : null}
    </div>
  );
}

interface Signals {
  newPools: PoolRowView[];
  trendingPools: PoolRowView[];
  observations: Observation[];
  sources: { newPools: Source; trending: Source };
}

export function MemecoinsClient() {
  const sig = useApi<Signals>("/api/onchain/signals", { refreshMs: 300_000 });
  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Rocket className="size-5" />}
        eyebrow="Intelligence"
        title="Memecoin Radar"
        description="Discover and investigate onchain tokens — Solana first. Filter pools by liquidity, activity, age and holder distribution, or paste a contract address for a full investigation report."
      />
      <Card className="mb-6">
        <CardContent className="pt-5">
          <div className="mb-2 text-sm font-medium">
            Investigate a token by contract address
          </div>
          <AddressSearch />
        </CardContent>
      </Card>

      <Tabs defaultValue="discover">
        <TabsList>
          <TabsTrigger value="discover">Discover</TabsTrigger>
          <TabsTrigger value="new">
            New Solana pools{sig.data ? ` (${sig.data.newPools.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="trending">Trending Solana pools</TabsTrigger>
          <TabsTrigger value="signals">
            Signals{sig.data ? ` (${sig.data.observations.length})` : ""}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="discover" className="mt-4">
          <Discover />
        </TabsContent>
        <TabsContent value="new" className="mt-4 space-y-3">
          <SectionTitle
            right={
              sig.data ? (
                <SourceInspector
                  sources={[sig.data.sources.newPools]}
                  methodology="Megafilter: Solana pools created in the last 24 hours with at least $50K reserves, newest first."
                />
              ) : null
            }
          >
            Pools created in the last 24 hours (≥ $50K liquidity)
          </SectionTitle>
          <ErrorState error={sig.error} onRetry={() => void sig.refresh()} />
          {sig.loading ? (
            <LoadingGrid rows={2} cols={1} />
          ) : sig.data?.newPools.length ? (
            <PoolTable pools={sig.data.newPools.map(withHealth)} />
          ) : (
            <EmptyState title="No new pools above the liquidity floor" />
          )}
        </TabsContent>
        <TabsContent value="trending" className="mt-4 space-y-3">
          <SectionTitle
            right={
              sig.data ? (
                <SourceInspector
                  sources={[sig.data.sources.trending]}
                  methodology="/onchain/networks/solana/trending_pools (24h)."
                />
              ) : null
            }
          >
            Trending on GeckoTerminal (24h)
          </SectionTitle>
          {sig.loading ? (
            <LoadingGrid rows={2} cols={1} />
          ) : sig.data?.trendingPools.length ? (
            <PoolTable pools={sig.data.trendingPools.map(withHealth)} />
          ) : (
            <EmptyState title="No trending pools returned" />
          )}
        </TabsContent>
        <TabsContent value="signals" className="mt-4 space-y-3">
          {sig.loading ? (
            <LoadingGrid rows={2} cols={1} />
          ) : sig.data?.observations.length ? (
            sig.data.observations.map((o) => (
              <ObservationCard key={o.id} o={o} />
            ))
          ) : (
            <EmptyState title="No onchain rules triggered" />
          )}
        </TabsContent>
      </Tabs>
      <p className="mt-6 text-xs text-subtle">
        Memecoins are extremely volatile and often thinly traded. TIDAL never
        labels a token as safe.
      </p>
      <Attribution className="mt-2" />
    </div>
  );
}
