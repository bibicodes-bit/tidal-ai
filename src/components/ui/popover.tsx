"use client";
import { Popover as P } from "radix-ui";
import * as React from "react";
import { cn } from "./cn";

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;

export function PopoverContent({
  className,
  align = "end",
  ...props
}: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content
        align={align}
        sideOffset={8}
        className={cn(
          "z-50 w-80 rounded-2xl border border-border-strong bg-surface-2 p-4 text-sm shadow-2xl shadow-black/50 outline-none",
          className,
        )}
        {...props}
      />
    </P.Portal>
  );
}
