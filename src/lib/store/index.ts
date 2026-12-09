import "server-only";
import { fileStore } from "./file";
import { supabaseStore } from "./supabase";
import type { Store } from "./types";

export * from "./types";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

/** Supabase when configured; otherwise the local JSON-file store. */
export function getStore(): Store {
  return isSupabaseConfigured() ? supabaseStore : fileStore;
}
