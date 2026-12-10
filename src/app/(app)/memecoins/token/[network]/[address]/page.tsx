import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { TokenReportClient } from "./token-report-client";

export const metadata: Metadata = { title: "Token Investigation Report" };

export default function TokenReportPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={4} />}>
      <TokenReportClient />
    </Suspense>
  );
}
