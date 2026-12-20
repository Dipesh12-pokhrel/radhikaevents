const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function normalizeOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin.toLowerCase();
  } catch {
    return null;
  }
}

export function verifyCsrf(request: Request): { ok: true } | { ok: false; error: string } {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return { ok: true };
  }

  // Require a non-simple custom header so cross-origin HTML forms cannot trigger state changes.
  const requestedWith = request.headers.get("x-requested-with");
  if (requestedWith !== "XMLHttpRequest" && requestedWith !== "fetch") {
    return { ok: false, error: "Missing required CSRF header." };
  }

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
  const expectedOrigins = new Set<string>();

  if (host) {
    expectedOrigins.add(`${proto}://${host}`.toLowerCase());
  }
  const configuredSiteUrl = normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL ?? null);
  if (configuredSiteUrl) {
    expectedOrigins.add(configuredSiteUrl);
  }

  const origin = normalizeOrigin(request.headers.get("origin"));
  const refererOrigin = normalizeOrigin(request.headers.get("referer"));
  const sourceOrigin = origin ?? refererOrigin;

  if (!sourceOrigin || !expectedOrigins.has(sourceOrigin)) {
    return { ok: false, error: "Cross-origin request rejected." };
  }

  return { ok: true };
}
