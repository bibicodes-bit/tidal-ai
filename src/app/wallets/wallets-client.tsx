"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  BadgeCheck,
  Copy,
  LogOut,
  PenLine,
  Search,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  Attribution,
  EmptyState,
  ErrorState,
  Freshness,
  LoadingGrid,
  MetricTile,
  PageHeader,
  SectionTitle,
  SourceInspector,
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
import { Input } from "@/components/ui/input";
import { fmtPrice, fmtUsd, shortAddr } from "@/lib/format";
import type { Metric, Source } from "@/lib/provenance";
import { apiFetch, useApi } from "@/lib/use-api";
import { Change } from "@/components/tidal/primitives";

interface Intel {
  address: string;
  retrievedAt: string;
  metrics: Metric[];
  holdings: {
    address: string;
    name: string | null;
    symbol: string | null;
    coingeckoId: string | null;
    balance: number | null;
    priceUsd: number | null;
    valueUsd: number | null;
    change24h: number | null;
    liquidityUsd: number | null;
    sharePct: number | null;
    flags: string[];
  }[];
  pnl: { metrics: Metric[]; unavailable: string | null };
  sources: Source[];
  notes: string[];
}

function toBase64(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function WalletIntel({ address }: { address: string }) {
  const { data, error, loading, refresh, refreshing } = useApi<Intel>(
    `/api/wallet/intel/${address}`,
  );
  const m = (k: string) => data?.metrics.find((x) => x.key === k);
  if (loading) return <LoadingGrid rows={1} cols={4} />;
  if (error) return <ErrorState error={error} onRetry={() => void refresh()} />;
  if (!data) return null;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs text-muted">{address}</span>
        <Freshness
          at={data.retrievedAt}
          onRefresh={() => void refresh()}
          refreshing={refreshing}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile metric={m("total_value")} emphasis />
        <MetricTile metric={m("weighted_24h")} emphasis />
        <MetricTile metric={m("top1")} emphasis />
        <MetricTile metric={m("flagged_value")} emphasis term="liquidity" />
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Holdings ({data.holdings.length})</CardTitle>
            <CardDescription>
              Tokens CoinGecko can price, sorted by value.
            </CardDescription>
          </div>
          <SourceInspector
            sources={data.sources}
            methodology="Balances and USD values from /onchain/wallets/{address}/balances. Flags are computed by TIDAL from pool reserves and listing status."
          />
        </CardHeader>
        <CardContent>
          {data.holdings.length === 0 ? (
            <EmptyState title="No priced token balances found" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="text-left text-[11px] uppercase tracking-wide text-subtle">
                  <tr>
                    <th className="py-2 font-medium">Token</th>
                    <th className="py-2 text-right font-medium">Balance</th>
                    <th className="py-2 text-right font-medium">Price</th>
                    <th className="py-2 text-right font-medium">Value</th>
                    <th className="py-2 text-right font-medium">Share</th>
                    <th className="py-2 text-right font-medium">24h</th>
                    <th className="py-2 pl-4 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.holdings.map((h) => (
                    <tr key={h.address}>
                      <td className="py-2">
                        <Link
                          href={`/memecoins/token/solana/${h.address}`}
                          className="hover:text-highlight"
                        >
                          {h.symbol ?? shortAddr(h.address)}
                        </Link>{" "}
                        <span className="text-xs text-subtle">{h.name}</span>
                      </td>
                      <td className="num py-2 text-right">
                        {h.balance === null
                          ? "—"
                          : h.balance.toLocaleString("en-US", {
                              maximumFractionDigits: 4,
                            })}
                      </td>
                      <td className="num py-2 text-right">
                        {h.priceUsd === null ? "—" : `$${fmtPrice(h.priceUsd)}`}
                      </td>
                      <td className="num py-2 text-right">
                        {fmtUsd(h.valueUsd)}
                      </td>
                      <td className="num py-2 text-right">
                        {h.sharePct === null
                          ? "—"
                          : `${h.sharePct.toFixed(1)}%`}
                      </td>
                      <td className="py-2 text-right">
                        <Change value={h.change24h} />
                      </td>
                      <td className="py-2 pl-4">
                        <div className="flex flex-wrap gap-1">
                          {h.flags.map((f) => (
                            <Badge key={f} tone="warn">
                              {f}
                            </Badge>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Profit & loss</CardTitle>
        </CardHeader>
        <CardContent>
          {data.pnl.unavailable ? (
            <p className="text-sm text-muted">{data.pnl.unavailable}</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {data.pnl.metrics.map((x) => (
                <MetricTile key={x.key} metric={x} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <ul className="space-y-1 text-xs text-subtle">
        {data.notes.map((n) => (
          <li key={n}>· {n}</li>
        ))}
      </ul>
    </div>
  );
}

export function WalletsClient() {
  const { publicKey, connected, disconnect, signMessage, wallet } = useWallet();
  const { setVisible } = useWalletModal();
  const session = useApi<{ wallet: string | null; anonymous: boolean }>(
    "/api/session",
  );
  const [signing, setSigning] = useState(false);
  const [lookup, setLookup] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);
  const address = publicKey?.toBase58() ?? null;
  const verified = Boolean(address && session.data?.wallet === address);
  const shown = viewing ?? address;

  const signIn = async () => {
    if (!address || !signMessage)
      return toast.error("This wallet does not support message signing.");
    setSigning(true);
    try {
      const { message } = await apiFetch<{ message: string }>(
        "/api/wallet/nonce",
        { method: "POST", body: JSON.stringify({ address }) },
      );
      const sig = await signMessage(new TextEncoder().encode(message));
      await apiFetch("/api/wallet/verify", {
        method: "POST",
        body: JSON.stringify({ address, signature: toBase64(sig) }),
      });
      toast.success(
        "Wallet verified — your watchlist and reports are now linked to this address",
      );
      void session.refresh();
    } catch (e) {
      toast.error(
        (e as { message?: string }).message ?? "Signing was cancelled",
      );
    } finally {
      setSigning(false);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Wallet className="size-5" />}
        eyebrow="Account"
        title="Connected Wallets"
        description="Connect a Solana wallet such as Phantom for read-only wallet intelligence and to link your watchlist to your address."
      />
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-pos/20 bg-pos-soft p-4 text-sm">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-pos" />
        <p className="text-muted">
          <span className="font-medium text-fg">
            Read-only and non-custodial.
          </span>{" "}
          TIDAL only reads your public address. It will never ask for your seed
          phrase or private key, never stores keys, and never requests a
          transaction. The optional sign-in uses a plain text message that
          cannot move funds.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Wallet connection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!connected || !address ? (
              <>
                <p className="text-sm text-muted">No wallet connected.</p>
                <Button variant="primary" onClick={() => setVisible(true)}>
                  <Wallet /> Connect wallet
                </Button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  {wallet?.adapter.icon ? (
                    <img
                      src={wallet.adapter.icon}
                      alt=""
                      className="size-8 rounded-lg"
                    />
                  ) : null}
                  <div>
                    <div className="text-sm font-medium">
                      {wallet?.adapter.name}
                    </div>
                    <button
                      type="button"
                      className="flex items-center gap-1 font-mono text-xs text-muted hover:text-fg"
                      onClick={() => {
                        void navigator.clipboard.writeText(address);
                        toast.success("Address copied");
                      }}
                    >
                      {shortAddr(address, 6)} <Copy className="size-3" />
                    </button>
                  </div>
                </div>
                {verified ? (
                  <Badge tone="pos">
                    <BadgeCheck className="size-3" /> Verified — watchlist
                    linked
                  </Badge>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted">
                      Optionally prove you own this address (free, no
                      transaction) to link your watchlist, rules and reports to
                      it across devices.
                    </p>
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={() => void signIn()}
                      disabled={signing}
                    >
                      <PenLine />{" "}
                      {signing
                        ? "Waiting for signature…"
                        : "Verify with a signed message"}
                    </Button>
                  </div>
                )}
                <div className="flex gap-2 border-t border-border pt-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      if (verified)
                        await apiFetch("/api/wallet/logout", {
                          method: "POST",
                        }).catch(() => undefined);
                      await disconnect();
                      void session.refresh();
                      toast.success("Wallet disconnected");
                    }}
                  >
                    <LogOut /> Disconnect
                  </Button>
                </div>
              </>
            )}
            <div className="border-t border-border pt-4">
              <SectionTitle>Look up any public address</SectionTitle>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = lookup.trim();
                  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) setViewing(v);
                  else toast.error("Enter a valid Solana address");
                }}
              >
                <Input
                  value={lookup}
                  onChange={(e) => setLookup(e.target.value)}
                  placeholder="Solana address"
                  className="font-mono text-xs"
                  aria-label="Solana address to analyse"
                />
                <Button type="submit" size="icon" aria-label="Analyse address">
                  <Search />
                </Button>
              </form>
              {viewing && address ? (
                <button
                  type="button"
                  className="mt-2 text-xs text-highlight hover:underline"
                  onClick={() => setViewing(null)}
                >
                  Back to my wallet
                </button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <div>
          {shown ? (
            <WalletIntel key={shown} address={shown} />
          ) : (
            <EmptyState
              title="Connect a wallet or look up an address"
              description="Wallet intelligence shows holdings, concentration, exposure to thinly traded tokens and (when available) PnL from CoinGecko's onchain wallet data."
            />
          )}
        </div>
      </div>
      <Attribution className="mt-8" />
    </div>
  );
}
