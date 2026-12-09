import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { WalletsClient } from "./wallets-client";

export const metadata: Metadata = { title: "Connected Wallets" };

export default function WalletsPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={2} />}>
      <WalletsClient />
    </Suspense>
  );
}
