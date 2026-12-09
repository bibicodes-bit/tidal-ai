import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { AskClient } from "./ask-client";

export const metadata: Metadata = { title: "Ask TIDAL" };

export default function AskPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={1} cols={2} />}>
      <AskClient />
    </Suspense>
  );
}
