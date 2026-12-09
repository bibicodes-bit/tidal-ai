import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { ResearchClient } from "./research-client";

export const metadata: Metadata = { title: "Market Research" };

export default function ResearchPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={4} />}>
      <ResearchClient />
    </Suspense>
  );
}
