import { ArrowRight, Clock } from "lucide-react";
import Link from "next/link";
import type { Guide } from "@/lib/learn/guides";

export function GuideList({ guides }: { guides: Guide[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {guides.map((g) => (
        <Link
          key={g.slug}
          href={`/learn/${g.slug}`}
          className="group flex flex-col rounded-2xl border border-border bg-surface/80 p-5 transition-colors hover:border-border-strong"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-subtle">
            <Clock className="size-3" /> {g.minutes} min read
          </div>
          <h2 className="mt-2 text-sm font-semibold">{g.title}</h2>
          <p className="mt-1 line-clamp-3 flex-1 text-sm text-muted">
            {g.definition}
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-highlight">
            Read guide{" "}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      ))}
    </div>
  );
}
