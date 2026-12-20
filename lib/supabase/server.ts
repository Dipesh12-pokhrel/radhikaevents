import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

export async function createSupabaseServerClient() {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Supabase is not configured. Set the public Supabase URL and publishable key.");

  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";

  return createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              secure: isProd ? true : options.secure,
              sameSite: (options.sameSite as "lax" | "strict" | "none" | undefined) ?? "lax",
              path: options.path ?? "/"
            })
          );
        } catch {
          // Server Components cannot write cookies; middleware refreshes the session.
        }
      }
    }
  });
}
