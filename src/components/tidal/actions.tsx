"use client";
import { Bookmark, BookmarkCheck, Download, Save, Star } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { apiFetch } from "@/lib/use-api";
import { Button } from "../ui/button";

/** Add an item to the watchlist. */
export function WatchButton({
  kind,
  refId,
  label,
  network,
  size = "sm",
}: {
  kind: "coin" | "token" | "pool" | "category" | "underlying";
  refId: string;
  label: string;
  network?: string;
  size?: "sm" | "md";
}) {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={done ? "accent" : "secondary"}
      size={size}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await apiFetch("/api/watchlist", {
            method: "POST",
            body: JSON.stringify({ kind, ref: refId, label, network }),
          });
          setDone(true);
          toast.success(`${label} added to your watchlist`);
        } catch (e) {
          toast.error(
            (e as { message?: string }).message ?? "Could not update watchlist",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {done ? <BookmarkCheck /> : <Bookmark />} {done ? "Watching" : "Watch"}
    </Button>
  );
}

/** Save a structured report (with its metrics and sources) to Saved Reports. */
export function SaveReportButton({
  type,
  title,
  subject,
  payload,
}: {
  type:
    | "research"
    | "founder"
    | "token"
    | "derivatives"
    | "liquidity"
    | "assistant";
  title: string;
  subject: string;
  payload: unknown;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <Button
      variant={saved ? "accent" : "secondary"}
      size="sm"
      disabled={busy || !payload}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await apiFetch<{ report: { id: string } }>("/api/reports", {
            method: "POST",
            body: JSON.stringify({ type, title, subject, payload }),
          });
          setSaved(r.report.id);
          toast.success("Report saved", {
            description: "Find it under Saved Reports.",
            action: {
              label: "Open",
              onClick: () => router.push(`/reports/${r.report.id}`),
            },
          });
        } catch (e) {
          toast.error(
            (e as { message?: string }).message ?? "Could not save report",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {saved ? <Star /> : <Save />} {saved ? "Saved" : "Save report"}
    </Button>
  );
}

/** Download a report as Markdown (generated client-side from structured data). */
export function DownloadButton({
  filename,
  build,
}: {
  filename: string;
  build: () => string;
}) {
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => {
        const blob = new Blob([build()], {
          type: "text/markdown;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Report downloaded");
      }}
    >
      <Download /> Download
    </Button>
  );
}
