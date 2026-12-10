import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { ProfileClient } from "./profile-client";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingGrid rows={1} cols={1} />}>
      <ProfileClient />
    </Suspense>
  );
}
