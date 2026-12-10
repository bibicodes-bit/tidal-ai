import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { WelcomeClient } from "./welcome-client";

export const metadata: Metadata = { title: "Choose a username" };

export default function WelcomePage() {
  return (
    <Suspense fallback={<LoadingGrid rows={1} cols={1} />}>
      <WelcomeClient />
    </Suspense>
  );
}
