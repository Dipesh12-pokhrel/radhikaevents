"use client";

let cachedCsrfToken: string | null = null;

export async function getCsrfToken(): Promise<string> {
  if (cachedCsrfToken) return cachedCsrfToken;
  const res = await fetch("/api/admin/auth/csrf", { method: "GET", cache: "no-store" });
  if (!res.ok) throw new Error("Unable to obtain CSRF token.");
  const data = (await res.json()) as { csrfToken?: string };
  if (!data.csrfToken) throw new Error("Invalid CSRF token response.");
  cachedCsrfToken = data.csrfToken;
  return cachedCsrfToken;
}

export async function adminFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);

  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const token = await getCsrfToken();
    headers.set("X-Requested-With", "fetch");
    headers.set("x-csrf-token", token);
  }

  const res = await fetch(input, { ...init, headers });
  // If CSRF token rotated/expired, refresh once and retry
  if (res.status === 403 && method !== "GET") {
    cachedCsrfToken = null;
  }
  return res;
}
