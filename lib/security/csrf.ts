const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function getCsrfCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-radhika_csrf" : "radhika_csrf";
}

function getCsrfSecret(): string {
  const configured = process.env.CSRF_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (configured) return configured;
  return "radhika-dev-csrf-fallback-secret";
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await globalThis.crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toHex(new Uint8Array(sig));
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function generateSignedCsrfToken(): Promise<string> {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  const nonce = toHex(bytes);
  const sig = await hmacSha256Hex(getCsrfSecret(), nonce);
  return `${nonce}.${sig}`;
}

export async function verifySignedCsrfToken(token: string | null | undefined): Promise<boolean> {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig || nonce.length !== 48 || sig.length !== 64) return false;

  const expectedSig = await hmacSha256Hex(getCsrfSecret(), nonce);
  return constantTimeEqualHex(sig, expectedSig);
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function normalizeOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin.toLowerCase();
  } catch {
    return null;
  }
}

export async function verifyCsrf(
  request: Request,
  options?: { requireToken?: boolean }
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return { ok: true };
  }

  const requestedWith = request.headers.get("x-requested-with");
  if (requestedWith !== "XMLHttpRequest" && requestedWith !== "fetch") {
    return { ok: false, error: "Missing required CSRF header." };
  }

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto") ||
    (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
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

  if (options?.requireToken !== false) {
    const cookieToken = parseCookieHeader(request.headers.get("cookie"), getCsrfCookieName());
    const headerToken = request.headers.get("x-csrf-token");
    if (
      !cookieToken ||
      !headerToken ||
      !constantTimeEqualHex(cookieToken, headerToken) ||
      !(await verifySignedCsrfToken(headerToken))
    ) {
      return { ok: false, error: "Invalid or missing CSRF token." };
    }
  }

  return { ok: true };
}
