import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { verifyCsrf } from "@/lib/security/csrf";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

function buildCsp(nonce: string): string {
  let supabaseOrigin = "";
  try {
    if (supabaseUrl) supabaseOrigin = new URL(supabaseUrl).origin;
  } catch {
    supabaseOrigin = "";
  }

  const isProd = process.env.NODE_ENV === "production";
  const scriptSrc = isProd
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com`
    : `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' https://challenges.cloudflare.com`;

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    `img-src 'self' data: blob: https://images.unsplash.com https://plus.unsplash.com ${supabaseOrigin}`.trim(),
    `connect-src 'self' ${supabaseOrigin} https://challenges.cloudflare.com`.trim(),
    "frame-src 'self' https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'"
  ].join("; ");
}

function applySecurityHeaders(response: NextResponse, nonce: string, pathname: string) {
  const isProd = process.env.NODE_ENV === "production";
  response.headers.set("Content-Security-Policy", buildCsp(nonce));
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (isProd) {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProd = process.env.NODE_ENV === "production";
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  if (pathname === "/admin") {
    const res = NextResponse.redirect(new URL("/admin/login", request.url));
    applySecurityHeaders(res, nonce, pathname);
    return res;
  }

  // Enforce CSRF on all state-changing /api/admin/* requests.
  if (pathname.startsWith("/api/admin/")) {
    const csrf = await verifyCsrf(request);
    if (!csrf.ok) {
      const res = NextResponse.json({ error: csrf.error }, { status: 403 });
      applySecurityHeaders(res, nonce, pathname);
      return res;
    }
  }

  if (!supabaseUrl || !supabasePublishableKey) {
    if (pathname.startsWith("/admin/dashboard") || pathname === "/admin/mfa" || pathname === "/admin/change-password") {
      const res = NextResponse.redirect(new URL("/admin/login?setup=required", request.url));
      applySecurityHeaders(res, nonce, pathname);
      return res;
    }
    if (pathname.startsWith("/api/admin/") && !pathname.startsWith("/api/admin/auth/")) {
      const res = NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
      applySecurityHeaders(res, nonce, pathname);
      return res;
    }
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    applySecurityHeaders(res, nonce, pathname);
    return res;
  }

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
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
  const sidCookieName = isProd ? "__Host-radhika_admin_sid" : "radhika_admin_sid";
  const hasServerSid = Boolean(request.cookies.get(sidCookieName)?.value);

  const isProtectedPage =
    pathname.startsWith("/admin/dashboard") || pathname === "/admin/mfa" || pathname === "/admin/change-password";

  if (isProtectedPage && (!data.user || !hasServerSid)) {
    const res = NextResponse.redirect(new URL("/admin/login?error=unauthorized", request.url));
    applySecurityHeaders(res, nonce, pathname);
    return res;
  }

  const isPublicAuthApi =
    pathname.startsWith("/api/admin/auth/login") ||
    pathname.startsWith("/api/admin/auth/logout") ||
    pathname.startsWith("/api/admin/auth/csrf");

  if (pathname.startsWith("/api/admin/") && !isPublicAuthApi && (!data.user || !hasServerSid)) {
    const res = NextResponse.json({ error: "Authentication required." }, { status: 401 });
    applySecurityHeaders(res, nonce, pathname);
    return res;
  }

  applySecurityHeaders(response, nonce, pathname);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
