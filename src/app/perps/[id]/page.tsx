import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { PerpAssetClient } from "./perp-asset-client";

export const metadata: Metadata = { title: "Perp investigation" };

export default function PerpAssetPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={4} />}>
      <PerpAssetClient />
    </Suspense>
  );
}
