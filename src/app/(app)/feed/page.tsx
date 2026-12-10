import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { FeedClient } from "./feed-client";

export const metadata: Metadata = { title: "Intelligence Feed" };

export default function FeedPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={3} cols={1} />}>
      <FeedClient />
    </Suspense>
  );
}
