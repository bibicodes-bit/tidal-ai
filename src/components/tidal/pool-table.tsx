"use client";
import Link from "next/link";
import { Badge } from "../ui/badge";
import { fmtHours, fmtPrice, fmtUsd } from "@/lib/format";
import { Change } from "./primitives";

export interface PoolRowView {
  id: string;
  network: string;
  address: string;
  name: string;
  dex: string | null;
  baseTokenAddress: string | null;
  baseSymbol: string | null;
  baseName: string | null;
  quoteSymbol: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  reserveUsd: number | null;
  ageHours: number | null;
  priceChange: {
    m5: number | null;
    h1: number | null;
    h6: number | null;
    h24: number | null;
  };
  volume: {
    m5: number | null;
    h1: number | null;
    h6: number | null;
    h24: number | null;
  };
  tx24h: {
    buys: number | null;
    sells: number | null;
    buyers: number | null;
    sellers: number | null;
  };
  volumeToReserve: number | null;
  health?: {
    label: "deep" | "moderate" | "thin" | "very_thin" | "unknown";
    notes: string[];
  };
}

const HEALTH_TONE = {
  deep: "pos",
  moderate: "info",
  thin: "warn",
  very_thin: "neg",
  unknown: "neutral",
} as const;

export function HealthBadge({ h }: { h?: PoolRowView["health"] }) {
  if (!h) return null;
  return (
    <Badge tone={HEALTH_TONE[h.label]} title={h.notes.join(" ")}>
      {h.label.replace("_", " ")}
    </Badge>
  );
}

export function PoolTable({
  pools,
  showToken = true,
  compareHref,
}: {
  pools: PoolRowView[];
  showToken?: boolean;
  compareHref?: (p: PoolRowView) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[980px] text-sm">
        <thead className="bg-surface-2/70 text-left text-[11px] uppercase tracking-wide text-subtle">
          <tr>
            <th className="px-4 py-3 font-medium">
              {showToken ? "Token / pool" : "Pool"}
            </th>
            <th className="px-3 py-3 text-right font-medium">Price</th>
            <th className="px-3 py-3 text-right font-medium">1h</th>
            <th className="px-3 py-3 text-right font-medium">24h</th>
            <th className="px-3 py-3 text-right font-medium">Volume 24h</th>
            <th className="px-3 py-3 text-right font-medium">Reserves</th>
            <th className="px-3 py-3 text-right font-medium">Vol / res.</th>
            <th className="px-3 py-3 text-right font-medium">FDV</th>
            <th className="px-3 py-3 text-right font-medium">Buys / sells</th>
            <th className="px-3 py-3 text-right font-medium">Age</th>
            <th className="px-4 py-3 font-medium">Liquidity</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {pools.map((p) => {
            const tokenHref = p.baseTokenAddress
              ? `/memecoins/token/${p.network}/${p.baseTokenAddress}`
              : null;
            return (
              <tr key={p.id} className="bg-surface/40 hover:bg-surface-2/60">
                <td className="px-4 py-2.5">
                  {tokenHref ? (
                    <Link
                      href={tokenHref}
                      className="font-medium hover:text-highlight"
                    >
                      {p.baseSymbol ?? p.name}
                    </Link>
                  ) : (
                    <span className="font-medium">
                      {p.baseSymbol ?? p.name}
                    </span>
                  )}
                  <div className="text-[11px] text-subtle">
                    {p.name} · {p.dex ?? "unknown DEX"}
                    {compareHref ? (
                      <>
                        {" · "}
                        <Link
                          href={compareHref(p)}
                          className="text-highlight hover:underline"
                        >
                          compare
                        </Link>
                      </>
                    ) : null}
                  </div>
                </td>
                <td className="num px-3 py-2.5 text-right">
                  {p.priceUsd === null ? "—" : `$${fmtPrice(p.priceUsd)}`}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Change value={p.priceChange.h1} decimals={1} />
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Change value={p.priceChange.h24} decimals={1} />
                </td>
                <td className="num px-3 py-2.5 text-right">
                  {fmtUsd(p.volume.h24)}
                </td>
                <td className="num px-3 py-2.5 text-right">
                  {fmtUsd(p.reserveUsd)}
                </td>
                <td className="num px-3 py-2.5 text-right">
                  {p.volumeToReserve === null
                    ? "—"
                    : `${p.volumeToReserve.toFixed(1)}×`}
                </td>
                <td className="num px-3 py-2.5 text-right">
                  {fmtUsd(p.fdvUsd)}
                </td>
                <td className="num px-3 py-2.5 text-right text-muted">
                  {p.tx24h.buys ?? "—"} / {p.tx24h.sells ?? "—"}
                </td>
                <td className="num px-3 py-2.5 text-right text-muted">
                  {fmtHours(p.ageHours)}
                </td>
                <td className="px-4 py-2.5">
                  <HealthBadge h={p.health} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
