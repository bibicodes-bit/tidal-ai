import { BookText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/tidal/primitives";
import { GLOSSARY } from "@/lib/learn/glossary";

export const metadata: Metadata = { title: "Crypto Glossary" };

export default function GlossaryPage() {
  const entries = Object.entries(GLOSSARY).sort((a, b) =>
    a[1].term.localeCompare(b[1].term),
  );
  const groups = new Map<string, typeof entries>();
  for (const e of entries) {
    const k = e[1].term[0].toUpperCase();
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<BookText className="size-5" />}
        eyebrow="Learning Centre"
        title="Crypto Glossary"
        description={`${entries.length} terms used across TIDAL, explained in plain language. The same explanations appear in the ⓘ tooltips next to metrics.`}
      />
      <nav aria-label="Letters" className="mb-6 flex flex-wrap gap-1">
        {[...groups.keys()].map((k) => (
          <a
            key={k}
            href={`#letter-${k}`}
            className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:text-fg"
          >
            {k}
          </a>
        ))}
      </nav>
      <div className="space-y-8">
        {[...groups.entries()].map(([k, list]) => (
          <section key={k} id={`letter-${k}`}>
            <h2 className="mb-3 text-sm font-semibold text-accent">{k}</h2>
            <dl className="grid gap-3 md:grid-cols-2">
              {list.map(([id, g]) => (
                <div
                  key={id}
                  id={id}
                  className="rounded-2xl border border-border bg-surface/70 p-4"
                >
                  <dt className="text-sm font-semibold">{g.term}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-muted">
                    {g.short}
                  </dd>
                  {g.guide ? (
                    <Link
                      href={`/learn/${g.guide}`}
                      className="mt-2 inline-block text-xs text-highlight hover:underline"
                    >
                      Read the full guide →
                    </Link>
                  ) : null}
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
