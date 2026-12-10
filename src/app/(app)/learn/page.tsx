import { GraduationCap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/tidal/primitives";
import { GUIDES } from "@/lib/learn/guides";
import { GuideList } from "./guide-list";

export const metadata: Metadata = { title: "Beginner Guides" };

export default function LearnPage() {
  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<GraduationCap className="size-5" />}
        eyebrow="Learning Centre"
        title="Beginner Guides"
        description="Plain-language explanations of the concepts behind every TIDAL metric. Each guide covers a definition, an example, why it matters, how to interpret it, common mistakes and where to see it in TIDAL."
      />
      <GuideList guides={GUIDES.filter((g) => g.track === "beginner")} />
      <p className="mt-8 text-sm text-muted">
        Ready for more? Continue with the{" "}
        <Link href="/learn/trading" className="text-highlight hover:underline">
          Trading Guides
        </Link>{" "}
        or browse the{" "}
        <Link href="/learn/glossary" className="text-highlight hover:underline">
          Crypto Glossary
        </Link>
        .
      </p>
    </div>
  );
}
