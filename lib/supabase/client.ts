"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./config";

export function createSupabaseBrowserClient() {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Supabase is not configured. Set the public Supabase URL and publishable key.");
  return createBrowserClient(config.url, config.publishableKey);
}
