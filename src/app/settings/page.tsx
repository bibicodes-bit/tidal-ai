import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { SettingsClient } from "./settings-client";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={2} cols={2} />}>
      <SettingsClient />
    </Suspense>
  );
}
