import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { LoginClient } from "./login-client";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingGrid rows={1} cols={1} />}>
      <LoginClient />
    </Suspense>
  );
}
