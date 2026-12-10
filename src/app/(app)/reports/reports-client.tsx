"use client";
import { FileText, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorState,
  LoadingGrid,
  PageHeader,
} from "@/components/tidal/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { fmtDateTime, timeAgo } from "@/lib/format";
import { apiFetch, useApi } from "@/lib/use-api";

interface ReportMeta {
  id: string;
  type: string;
  title: string;
  subject: string;
  createdAt: string;
}

const TYPE_LABEL: Record<string, string> = {
  research: "Research",
  founder: "Founder",
  token: "Token",
  derivatives: "Derivatives",
  liquidity: "Liquidity",
  assistant: "Ask TIDAL",
};

export function ReportsClient() {
  const { data, error, loading, refresh } = useApi<{ reports: ReportMeta[] }>(
    "/api/reports",
  );
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const list = useMemo(
    () =>
      (data?.reports ?? []).filter(
        (r) =>
          (type === "all" || r.type === type) &&
          (!q ||
            `${r.title} ${r.subject}`.toLowerCase().includes(q.toLowerCase())),
      ),
    [data, q, type],
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<FileText className="size-5" />}
        eyebrow="AI Assistant"
        title="Saved Reports"
        description="Reports you saved from research, token investigations, derivatives, founder analysis and Ask TIDAL. Each keeps the metrics, methodology and sources as they were when saved."
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search saved reports…"
          className="sm:max-w-xs"
          aria-label="Search saved reports"
        />
        <Select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="sm:w-48"
          aria-label="Report type"
        >
          <option value="all">All types</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? (
        <LoadingGrid rows={2} cols={3} />
      ) : !list.length ? (
        <EmptyState
          title={
            data?.reports.length ? "No reports match" : "No saved reports yet"
          }
          description="Use “Save report” on any research, investigation or Ask TIDAL answer."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((r) => (
            <li
              key={r.id}
              className="flex flex-col rounded-2xl border border-border bg-surface/80 p-5"
            >
              <div className="flex items-center justify-between">
                <Badge tone="accent">{TYPE_LABEL[r.type] ?? r.type}</Badge>
                <span
                  className="text-[11px] text-subtle"
                  title={fmtDateTime(r.createdAt)}
                >
                  {timeAgo(r.createdAt)}
                </span>
              </div>
              <Link
                href={`/reports/${r.id}`}
                className="mt-2 flex-1 text-sm font-semibold hover:text-highlight"
              >
                {r.title}
              </Link>
              <div className="mt-1 truncate text-xs text-subtle">
                {r.subject}
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${r.title}`}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Delete “${r.title}”? This cannot be undone.`,
                      )
                    )
                      return;
                    await apiFetch(`/api/reports/${r.id}`, {
                      method: "DELETE",
                    }).catch(() => toast.error("Could not delete"));
                    void refresh();
                  }}
                >
                  <Trash2 /> Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
