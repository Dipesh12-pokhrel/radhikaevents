import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { verifyCsrf } from "@/lib/security/csrf";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProd = process.env.NODE_ENV === "production";

  // Enforce CSRF on all state-changing /api/admin/* requests.
  if (pathname.startsWith("/api/admin/")) {
    const csrf = verifyCsrf(request);
    if (!csrf.ok) {
      return NextResponse.json({ error: csrf.error }, { status: 403 });
    }
  }

  if (!supabaseUrl || !supabasePublishableKey) {
    if (pathname.startsWith("/admin/dashboard")) {
      return NextResponse.redirect(new URL("/admin?setup=required", request.url));
    }
    if (pathname.startsWith("/api/admin/") && !pathname.startsWith("/api/admin/auth/")) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            secure: isProd ? true : options.secure,
            sameSite: (options.sameSite as "lax" | "strict" | "none" | undefined) ?? "lax",
            path: options.path ?? "/"
          })
        );
      }
    }
  });

  const { data } = await supabase.auth.getUser();

  if (pathname.startsWith("/admin/dashboard") && !data.user) {
    return NextResponse.redirect(new URL("/admin?error=unauthorized", request.url));
  }

  if (pathname.startsWith("/api/admin/") && !pathname.startsWith("/api/admin/auth/login") && !pathname.startsWith("/api/admin/auth/logout") && !data.user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (pathname.startsWith("/admin")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  }

  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/auth/:path*", "/api/admin/:path*"]
};
