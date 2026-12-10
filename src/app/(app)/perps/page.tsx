import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { PerpsClient } from "./perps-client";

export const metadata: Metadata = { title: "Perp Intelligence" };

export default function PerpsPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={4} />}>
      <PerpsClient />
    </Suspense>
  );
}
