import test from "node:test";
import assert from "node:assert/strict";
import { verifyCsrf } from "../lib/security/csrf.ts";
import { readJsonBodyWithLimit } from "../lib/security/request.ts";

test("verifyCsrf allows GET requests without custom headers", () => {
  const req = new Request("http://localhost:3000/api/admin/enquiries", { method: "GET" });
  assert.deepEqual(verifyCsrf(req), { ok: true });
});

test("verifyCsrf rejects POST without X-Requested-With header", () => {
  const req = new Request("http://localhost:3000/api/admin/enquiries", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      host: "localhost:3000"
    }
  });
  const result = verifyCsrf(req);
  assert.equal(result.ok, false);
});

test("verifyCsrf rejects cross-origin POST even with X-Requested-With header", () => {
  const req = new Request("http://localhost:3000/api/admin/enquiries", {
    method: "POST",
    headers: {
      origin: "https://evil.example",
      host: "localhost:3000",
      "x-requested-with": "fetch"
    }
  });
  const result = verifyCsrf(req);
  assert.equal(result.ok, false);
});

test("verifyCsrf allows same-origin POST with X-Requested-With header", () => {
  const req = new Request("http://localhost:3000/api/admin/enquiries", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "x-requested-with": "fetch"
    }
  });
  assert.deepEqual(verifyCsrf(req), { ok: true });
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
