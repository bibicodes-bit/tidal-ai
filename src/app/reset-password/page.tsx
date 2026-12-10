import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { ResetPasswordClient } from "./reset-password-client";

export const metadata: Metadata = { title: "Reset password" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={1} cols={1} />}>
      <ResetPasswordClient />
    </Suspense>
  );
}
