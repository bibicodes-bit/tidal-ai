import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { MemecoinsClient } from "./memecoins-client";

export const metadata: Metadata = { title: "Memecoin Radar" };

export default function MemecoinsPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={3} />}>
      <MemecoinsClient />
    </Suspense>
  );
}
