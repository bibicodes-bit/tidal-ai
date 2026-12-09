"use client";
import { Tabs as T } from "radix-ui";
import * as React from "react";
import { cn } from "./cn";

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof T.List>) {
  return (
    <T.List
      className={cn(
        "inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        "rounded-lg px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:text-fg data-[state=active]:bg-surface-3 data-[state=active]:text-fg",
        className,
      )}
      {...props}
    />
  );
}
