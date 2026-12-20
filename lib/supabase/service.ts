import { createClient } from "@supabase/supabase-js";

export function getSupabaseServiceConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
}

export function createSupabaseServiceClient() {
  if (typeof window !== "undefined") {
    throw new Error("createSupabaseServiceClient must only be called on the server.");
  }

  const config = getSupabaseServiceConfig();
  if (!config) {
    throw new Error("Supabase service-role configuration is missing.");
  }

  return createClient(config.url, config.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}
