import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { DashboardClient } from "./dashboard-client";

export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={4} />}>
      <DashboardClient />
    </Suspense>
  );
}
