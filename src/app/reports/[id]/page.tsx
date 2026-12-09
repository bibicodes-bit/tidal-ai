import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { ReportDetailClient } from "./report-detail-client";

export const metadata: Metadata = { title: "Saved report" };

export default function ReportDetailPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={3} />}>
      <ReportDetailClient />
    </Suspense>
  );
}
