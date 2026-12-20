import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { sendEnquiryNotificationEmail } from "../lib/email/resend.ts";

function loadEnvLocal(): Record<string, string> {
  const envPath = path.join(process.cwd(), ".env.local");
  const vars: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return vars;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) vars[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return vars;
}

const localEnv = loadEnvLocal();
const baseUrl = (process.env.TEST_BASE_URL || "").replace(/\/$/, "");
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || localEnv.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || localEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
const nonAdminToken = process.env.TEST_NON_ADMIN_JWT || "";

const ADMIN_ROUTES: { method: "GET" | "POST" | "PATCH" | "DELETE"; path: string }[] = [
  { method: "GET", path: "/api/admin/categories" },
  { method: "POST", path: "/api/admin/categories" },
  { method: "GET", path: "/api/admin/photos" },
  { method: "POST", path: "/api/admin/photos" },
  { method: "GET", path: "/api/admin/enquiries" },
  { method: "PATCH", path: "/api/admin/enquiries" },
  { method: "DELETE", path: "/api/admin/enquiries" },
  { method: "POST", path: "/api/admin/enquiries/00000000-0000-0000-0000-000000000000/retry-email" },
  { method: "GET", path: "/api/admin/content?section=gallery" },
  { method: "GET", path: "/api/admin/auth/mfa" }
];

test("Anonymous requests to every /api/admin/* route are rejected with 401/403", async (t) => {
  if (!baseUrl) {
    t.skip("Set TEST_BASE_URL (e.g. http://localhost:3000) to run live API integration tests");
    return;
  }

  for (const route of ADMIN_ROUTES) {
    const res = await fetch(`${baseUrl}${route.path}`, {
      method: route.method,
      headers: {
        Origin: baseUrl,
        "X-Requested-With": "fetch",
        "Content-Type": "application/json"
      },
      body: route.method === "GET" ? undefined : JSON.stringify({})
    });
    assert.ok(
      res.status === 401 || res.status === 403,
      `Expected 401/403 for anon ${route.method} ${route.path}, got ${res.status}`
    );
  }
});

test("Non-admin authenticated requests to every /api/admin/* route are rejected with 401/403", async (t) => {
  if (!baseUrl || !nonAdminToken) {
    t.skip("Set TEST_BASE_URL and TEST_NON_ADMIN_JWT to run non-admin RBAC integration tests");
    return;
  }

  for (const route of ADMIN_ROUTES) {
    const res = await fetch(`${baseUrl}${route.path}`, {
      method: route.method,
      headers: {
        Origin: baseUrl,
        "X-Requested-With": "fetch",
        "Content-Type": "application/json",
        Authorization: `Bearer ${nonAdminToken}`
      },
      body: route.method === "GET" ? undefined : JSON.stringify({})
    });
    assert.ok(
      res.status === 401 || res.status === 403,
      `Expected 401/403 for non-admin ${route.method} ${route.path}, got ${res.status}`
    );
  }
});

test("Direct Supabase Storage access to private event-gallery bucket is rejected for anon key", async (t) => {
  if (process.env.RUN_LIVE_TESTS !== "1" || !supabaseUrl || !anonKey) {
    t.skip("Set RUN_LIVE_TESTS=1 with .env.local to run live Supabase Storage test");
    return;
  }

  const res = await fetch(`${supabaseUrl}/storage/v1/object/event-gallery/gallery/2026/12/nonexistent.jpg`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`
    }
  });

  assert.ok(
    res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404,
    `Expected private storage rejection (400/401/403/404), got ${res.status}`
  );
});

test("Rate limiting triggers 429 on repeated /api/admin/auth/login and /api/enquiries requests", async (t) => {
  if (!baseUrl) {
    t.skip("Set TEST_BASE_URL (e.g. http://localhost:3000) to run live rate-limit integration tests");
    return;
  }

  let login429 = false;
  for (let i = 0; i < 12; i++) {
    const res = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: "POST",
      headers: {
        Origin: baseUrl,
        "X-Requested-With": "fetch",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email: "ratelimit-test@example.com", password: "wrong-password-123" })
    });
    if (res.status === 429) {
      login429 = true;
      break;
    }
  }
  assert.equal(login429, true, "Expected 429 rate-limit response on repeated login attempts");

  let enquiry429 = false;
  for (let i = 0; i < 8; i++) {
    const res = await fetch(`${baseUrl}/api/enquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: "Rate Limit Test",
        email: "ratelimit@example.com",
        phone: "9800000000",
        event_type: "Wedding",
        _form_loaded_at: Date.now() - 5000
      })
    });
    if (res.status === 429) {
      enquiry429 = true;
      break;
    }
  }
  assert.equal(enquiry429, true, "Expected 429 rate-limit response on repeated enquiry submissions");
});

test("Duplicate-email prevention sends consistent Idempotency-Key header across retries", async () => {
  const capturedKeys: string[] = [];
  const originalFetch = globalThis.fetch;
  const prevEnv = {
    key: process.env.RESEND_API_KEY,
    from: process.env.RESEND_FROM_EMAIL,
    to: process.env.ADMIN_NOTIFICATION_EMAIL
  };

  process.env.RESEND_API_KEY = "re_test_mock_key";
  process.env.RESEND_FROM_EMAIL = "noreply@example.com";
  process.env.ADMIN_NOTIFICATION_EMAIL = "admin@example.com";

  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    capturedKeys.push(headers["Idempotency-Key"] ?? "");
    return new Response(JSON.stringify({ error: "transient" }), { status: 503 });
  }) as typeof fetch;

  try {
    const result = await sendEnquiryNotificationEmail(
      {
        id: "00000000-0000-0000-0000-000000000001",
        full_name: "Test User",
        email: "user@example.com",
        phone: "9800000000",
        event_type: "Wedding",
        event_date: null,
        expected_guests: null,
        location: null,
        estimated_budget_npr: null,
        requirements: null,
        idempotency_key: "enq-fixed-idempotency-key"
      },
      2
    );

    assert.equal(result.ok, false);
    assert.equal(result.attempts, 2);
    assert.deepEqual(capturedKeys, ["enq-fixed-idempotency-key", "enq-fixed-idempotency-key"]);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.RESEND_API_KEY = prevEnv.key;
    process.env.RESEND_FROM_EMAIL = prevEnv.from;
    process.env.ADMIN_NOTIFICATION_EMAIL = prevEnv.to;
  }
});
