import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { LiquidityClient } from "./liquidity-client";

export const metadata: Metadata = { title: "Liquidity Intelligence" };

export default function LiquidityPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={4} />}>
      <LiquidityClient />
    </Suspense>
  );
}
