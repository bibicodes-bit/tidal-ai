import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { AnalystClient } from "./analyst-client";

export const metadata: Metadata = { title: "AI Analyst" };

export default function AnalystPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={2} />}>
      <AnalystClient />
    </Suspense>
  );
}
