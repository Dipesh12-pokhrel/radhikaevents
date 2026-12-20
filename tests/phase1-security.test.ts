import test from "node:test";
import assert from "node:assert/strict";
import {
  generateSignedCsrfToken,
  getCsrfCookieName,
  verifyCsrf,
  verifySignedCsrfToken
} from "../lib/security/csrf.ts";
import { readJsonBodyWithLimit } from "../lib/security/request.ts";
import { validatePasswordPolicy } from "../lib/security/password.ts";

test("verifyCsrf allows GET requests without custom headers", async () => {
  const req = new Request("http://localhost:3000/api/admin/enquiries", { method: "GET" });
  assert.deepEqual(await verifyCsrf(req), { ok: true });
});

test("verifyCsrf rejects POST without X-Requested-With or CSRF token", async () => {
  const req = new Request("http://localhost:3000/api/admin/enquiries", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      host: "localhost:3000"
    }
  });
  const result = await verifyCsrf(req);
  assert.equal(result.ok, false);
});

test("verifyCsrf rejects cross-origin POST even with valid signed CSRF token", async () => {
  const token = await generateSignedCsrfToken();
  const req = new Request("http://localhost:3000/api/admin/enquiries", {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      host: "localhost:3000",
      "x-requested-with": "fetch",
      "x-csrf-token": token,
      cookie: `${getCsrfCookieName()}=${encodeURIComponent(token)}`
    }
  });
  const result = await verifyCsrf(req);
  assert.equal(result.ok, false);
});

test("verifyCsrf rejects tampered or mismatched CSRF token", async () => {
  const token = await generateSignedCsrfToken();
  const tampered = `${token.slice(0, -1)}x`;
  assert.equal(await verifySignedCsrfToken(tampered), false);

  const req = new Request("http://localhost:3000/api/admin/enquiries", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "x-requested-with": "fetch",
      "x-csrf-token": tampered,
      cookie: `${getCsrfCookieName()}=${encodeURIComponent(token)}`
    }
  });
  assert.equal((await verifyCsrf(req)).ok, false);
});

test("verifyCsrf allows same-origin POST with X-Requested-With and valid signed CSRF token", async () => {
  const token = await generateSignedCsrfToken();
  const req = new Request("http://localhost:3000/api/admin/enquiries", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "x-requested-with": "fetch",
      "x-csrf-token": token,
      cookie: `${getCsrfCookieName()}=${encodeURIComponent(token)}`
    }
  });
  assert.deepEqual(await verifyCsrf(req), { ok: true });
});

test("readJsonBodyWithLimit rejects oversized payloads with 413", async () => {
  const req = new Request("http://localhost:3000/api/enquiries", {
    method: "POST",
    body: JSON.stringify({ data: "x".repeat(500) })
  });
  const result = await readJsonBodyWithLimit(req, 100);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 413);
  }
});

test("validatePasswordPolicy rejects short, common, and email-containing passwords", async () => {
  const shortRes = await validatePasswordPolicy("TooShort123", "admin@example.com");
  assert.equal(shortRes.ok, false);

  const commonRes = await validatePasswordPolicy("12345678901234", "admin@example.com");
  assert.equal(commonRes.ok, false);

  const emailRes = await validatePasswordPolicy("my-secret-admin@example.com-pass", "admin@example.com");
  assert.equal(emailRes.ok, false);

  const strongRes = await validatePasswordPolicy("Correct-Horse-Battery-Staple-2026!", "admin@example.com");
  assert.equal(strongRes.ok, true);
});
