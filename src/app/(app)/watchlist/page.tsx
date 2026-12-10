import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { WatchlistClient } from "./watchlist-client";

export const metadata: Metadata = { title: "Watchlist" };

export default function WatchlistPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={2} />}>
      <WatchlistClient />
    </Suspense>
  );
}
