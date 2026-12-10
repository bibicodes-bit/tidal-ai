"use client";
import { useEffect } from "react";

/** Removes the pre-paint ocean cover on pages without the welcome gate. */
export function EntryCoverRelease() {
  useEffect(() => {
    document.documentElement.removeAttribute("data-entry");
  }, []);
  return null;
}
