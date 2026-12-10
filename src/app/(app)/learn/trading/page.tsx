import { BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/tidal/primitives";
import { GUIDES } from "@/lib/learn/guides";
import { GuideList } from "../guide-list";

export const metadata: Metadata = { title: "Trading Guides" };

export default function TradingGuidesPage() {
  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<BarChart3 className="size-5" />}
        eyebrow="Learning Centre"
        title="Trading Guides"
        description="Derivatives, liquidity and market-structure concepts used in Perp Intelligence, Liquidity Intelligence and the Intelligence Feed."
      />
      <GuideList guides={GUIDES.filter((g) => g.track === "trading")} />
    </div>
  );
}
