import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { ReportsClient } from "./reports-client";

export const metadata: Metadata = { title: "Saved Reports" };

export default function ReportsPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={3} />}>
      <ReportsClient />
    </Suspense>
  );
}
