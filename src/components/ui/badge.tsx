import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "./cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium leading-5 border",
  {
    variants: {
      tone: {
        neutral: "bg-surface-2 text-muted border-border",
        pos: "bg-pos-soft text-pos border-pos/20",
        neg: "bg-neg-soft text-neg border-neg/20",
        warn: "bg-warn-soft text-warn border-warn/25",
        info: "bg-highlight-soft text-highlight border-highlight/20",
        accent: "bg-accent-soft text-accent-fg border-accent/20",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
