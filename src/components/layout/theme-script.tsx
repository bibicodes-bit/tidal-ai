"use client";
import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";
import { ENTRY_INIT_SCRIPT, THEME_INIT_SCRIPT } from "@/lib/theme-script";

/**
 * Emits the theme init script into the server HTML so the saved theme is
 * applied before first paint. Inserted once (initial document only); the
 * data-theme attribute it sets on <html> persists across client navigations.
 */
export function ThemeScript() {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return (
      <script
        dangerouslySetInnerHTML={{
          __html: THEME_INIT_SCRIPT + ENTRY_INIT_SCRIPT,
        }}
      />
    );
  });
  return null;
}
