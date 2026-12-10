import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  Target,
  TriangleAlert,
  Wand2,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadingGrid } from "@/components/tidal/primitives";
import { GUIDES, getGuide } from "@/lib/learn/guides";

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/learn/[slug]">): Promise<Metadata> {
  const g = getGuide((await params).slug);
  return { title: g?.title ?? "Guide" };
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof BookOpen;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-surface/70 p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4 text-highlight" /> {title}
      </h2>
      <div className="mt-2 text-sm leading-relaxed text-muted">{children}</div>
    </section>
  );
}

async function GuideBody({
  params,
}: {
  params: PageProps<"/learn/[slug]">["params"];
}) {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) notFound();
  const idx = GUIDES.indexOf(g);
  const next = GUIDES[(idx + 1) % GUIDES.length];
  return (
    <article className="mx-auto max-w-3xl animate-fade-up">
      <Link
        href={g.track === "trading" ? "/learn/trading" : "/learn"}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" />{" "}
        {g.track === "trading" ? "Trading Guides" : "Beginner Guides"}
      </Link>
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
        {g.track === "trading" ? "Trading guide" : "Beginner guide"} ·{" "}
        {g.minutes} min
      </div>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{g.title}</h1>
      <div className="mt-6 space-y-4">
        <Section icon={BookOpen} title="Definition">
          <p className="text-fg">{g.definition}</p>
        </Section>
        <Section icon={Lightbulb} title="A simple example">
          <p>{g.example}</p>
        </Section>
        <Section icon={Target} title="Why it matters">
          <p>{g.whyItMatters}</p>
        </Section>
        <Section icon={CheckCircle2} title="How to interpret it">
          <ul className="list-disc space-y-1 pl-5">
            {g.howToInterpret.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Section>
        <Section icon={TriangleAlert} title="Common mistakes">
          <ul className="list-disc space-y-1 pl-5">
            {g.commonMistakes.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Section>
        <Section icon={Wand2} title="See it in TIDAL">
          <div className="flex flex-wrap gap-2">
            {g.related.map((r) => (
              <Link
                key={r.href + r.label}
                href={r.href}
                className="rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-xs text-fg hover:border-highlight/50"
              >
                {r.label}
              </Link>
            ))}
          </div>
        </Section>
      </div>
      <Link
        href={`/learn/${next.slug}`}
        className="mt-8 flex items-center justify-between rounded-2xl border border-border bg-surface/60 p-4 text-sm hover:border-border-strong"
      >
        <span>
          <span className="block text-[11px] text-subtle">Next guide</span>
          {next.title}
        </span>
        <ArrowRight className="size-4 text-highlight" />
      </Link>
    </article>
  );
}

export default function GuidePage({ params }: PageProps<"/learn/[slug]">) {
  return (
    <Suspense fallback={<LoadingGrid rows={3} cols={1} />}>
      <GuideBody params={params} />
    </Suspense>
  );
}
