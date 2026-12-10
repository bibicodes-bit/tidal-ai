import { Compass } from "lucide-react";
import Link from "next/link";
import { EntryCoverRelease } from "@/components/entry/cover-release";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <EntryCoverRelease />
      <Compass className="size-10 text-subtle" />
      <h1 className="mt-4 text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        This page does not exist. Use the sidebar or search to find an asset,
        sector or token.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-xl bg-highlight px-4 py-2 text-sm font-medium text-on-highlight"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
