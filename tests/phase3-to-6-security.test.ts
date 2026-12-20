import test from "node:test";
import assert from "node:assert/strict";
import { validateUploadedImageBuffer, MAX_IMAGE_BYTES, buildStoragePaths } from "../lib/security/image.ts";
import { escapeHtml, sanitizeEmailHeader } from "../lib/email/resend.ts";

test("validateUploadedImageBuffer accepts valid JPEG, PNG, and WebP magic bytes", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x00, 0x00, 0x00, 0x00]), Buffer.from("WEBP")]);

  assert.deepEqual(validateUploadedImageBuffer(jpeg), { ok: true, type: { mime: "image/jpeg", ext: "jpg" } });
  assert.deepEqual(validateUploadedImageBuffer(png), { ok: true, type: { mime: "image/png", ext: "png" } });
  assert.deepEqual(validateUploadedImageBuffer(webp), { ok: true, type: { mime: "image/webp", ext: "webp" } });
});

test("validateUploadedImageBuffer rejects renamed HTML, SVG, EXE, and polyglot files", () => {
  const html = Buffer.from("<!DOCTYPE html><html><script>alert(1)</script></html>");
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
  const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
  const polyglotJpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    Buffer.from("<script>/* polyglot */</script>")
  ]);

  assert.equal(validateUploadedImageBuffer(html).ok, false);
  assert.equal(validateUploadedImageBuffer(svg).ok, false);
  assert.equal(validateUploadedImageBuffer(exe).ok, false);
  assert.equal(validateUploadedImageBuffer(polyglotJpeg).ok, false);
});

test("validateUploadedImageBuffer rejects empty and oversized (>10MB) files", () => {
  assert.equal(validateUploadedImageBuffer(Buffer.alloc(0)).ok, false);
  const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 1);
  oversized[0] = 0xff;
  oversized[1] = 0xd8;
  oversized[2] = 0xff;
  assert.equal(validateUploadedImageBuffer(oversized).ok, false);
});

test("buildStoragePaths uses UUIDs and gallery/yyyy/mm structure, never user filenames", () => {
  const { imagePath, thumbnailPath } = buildStoragePaths("jpg", new Date("2026-12-20T00:00:00Z"));
  assert.match(imagePath, /^gallery\/2026\/12\/[0-9a-f-]{36}\.jpg$/);
  assert.match(thumbnailPath, /^gallery\/2026\/12\/thumb_[0-9a-f-]{36}\.webp$/);
});

test("escapeHtml neutralizes XSS payloads in inquiry and gallery fields", () => {
  const payload = '<img src=x onerror="alert(1)"> & <script>alert(2)</script>';
  const escaped = escapeHtml(payload);
  assert.equal(escaped.includes("<script>"), false);
  assert.equal(escaped.includes("<img"), false);
  assert.ok(escaped.includes("&lt;script&gt;"));
});

test("sanitizeEmailHeader prevents CRLF email header injection", () => {
  const malicious = "test@example.com\r\nBcc: attacker@evil.com\nSubject: Hacked";
  const sanitized = sanitizeEmailHeader(malicious);
  assert.equal(/[\r\n]/.test(sanitized), false);
});
