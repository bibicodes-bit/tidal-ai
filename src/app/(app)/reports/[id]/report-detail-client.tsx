"use client";
import { ArrowLeft, FileText } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DownloadButton } from "@/components/tidal/actions";
import {
  EmptyState,
  ErrorState,
  LoadingGrid,
  MetricList,
  PageHeader,
} from "@/components/tidal/primitives";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { describeSource, type Metric, type Source } from "@/lib/provenance";
import { fmtDateTime, formatMetric } from "@/lib/format";
import { useApi } from "@/lib/use-api";

interface Report {
  id: string;
  type: string;
  title: string;
  subject: string;
  payload: unknown;
  createdAt: string;
}

const isMetric = (x: unknown): x is Metric =>
  !!x &&
  typeof x === "object" &&
  "key" in x &&
  "label" in x &&
  "unit" in x &&
  "methodology" in x &&
  "sources" in x;
const isSource = (x: unknown): x is Source =>
  !!x &&
  typeof x === "object" &&
  "endpoint" in x &&
  "retrievedAt" in x &&
  !("label" in x);

/** Walk a saved payload and collect every metric and source it contains. */
function collect(payload: unknown) {
  const metrics = new Map<string, Metric>();
  const sources = new Map<string, Source>();
  const walk = (x: unknown, depth: number) => {
    if (depth > 8 || !x || typeof x !== "object") return;
    if (isMetric(x)) {
      if (!metrics.has(x.key + x.label)) metrics.set(x.key + x.label, x);
      x.sources.forEach((s) => sources.set(describeSource(s), s));
      return;
    }
    if (isSource(x)) {
      sources.set(describeSource(x), x);
      return;
    }
    for (const v of Array.isArray(x) ? x.slice(0, 200) : Object.values(x))
      walk(v, depth + 1);
  };
  walk(payload, 0);
  return { metrics: [...metrics.values()], sources: [...sources.values()] };
}

export function ReportDetailClient() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, refresh } = useApi<{ report: Report }>(
    `/api/reports/${id}`,
  );
  const r = data?.report;
  const { metrics, sources } = r
    ? collect(r.payload)
    : { metrics: [], sources: [] };
  const answer = (
    r?.payload as { answer?: { headline: string; body: string } } | undefined
  )?.answer;

  const md = () =>
    r
      ? `# ${r.title}\n\nSaved ${fmtDateTime(r.createdAt)} · ${r.subject}\n\n${answer ? `${answer.headline}\n\n${answer.body}\n\n` : ""}| Metric | Value | Methodology |\n|---|---|---|\n${metrics.map((m) => `| ${m.label} | ${m.value === null ? "Unavailable" : formatMetric(m.value, m.unit, m.key)} | ${m.methodology} |`).join("\n")}\n\n## Sources\n${sources.map((s) => `- ${describeSource(s)} (retrieved ${s.retrievedAt})`).join("\n")}\n`
      : "";

  return (
    <div className="animate-fade-up">
      <Link
        href="/reports"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" /> Saved Reports
      </Link>
      <ErrorState error={error} onRetry={() => void refresh()} />
      {loading ? <LoadingGrid rows={2} cols={2} /> : null}
      {r ? (
        <>
          <PageHeader
            icon={<FileText className="size-5" />}
            eyebrow={`Saved ${fmtDateTime(r.createdAt)}`}
            title={r.title}
            description={`${r.subject} · Figures are as of when the report was saved; open the live page for current data.`}
            actions={
              <>
                <DownloadButton
                  filename={`tidal-report-${r.id}.md`}
                  build={md}
                />
                <DownloadButton
                  filename={`tidal-report-${r.id}.json`}
                  build={() => JSON.stringify(r, null, 2)}
                />
              </>
            }
          />
          {answer ? (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>{answer.headline}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
                  {answer.body}
                </p>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
            <Card>
              <CardHeader>
                <CardTitle>Metrics ({metrics.length})</CardTitle>
              </CardHeader>
              <CardContent className="pt-1">
                {metrics.length ? (
                  <MetricList metrics={metrics} />
                ) : (
                  <EmptyState title="No structured metrics in this report" />
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Sources ({sources.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1.5 font-mono text-[11px] text-muted">
                  {sources.map((s, i) => (
                    <li key={i}>
                      {describeSource(s)}
                      <div className="text-subtle">
                        retrieved {fmtDateTime(s.retrievedAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
