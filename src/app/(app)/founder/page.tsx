import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { FounderClient } from "./founder-client";

export const metadata: Metadata = { title: "Founder Intelligence" };

export default function FounderPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={4} />}>
      <FounderClient />
    </Suspense>
  );
}
