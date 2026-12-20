import crypto from "node:crypto";

export const MIN_PASSWORD_LENGTH = 14;
export const MAX_PASSWORD_LENGTH = 128;

// Bundled common/breached passwords for offline fallback
const COMMON_PASSWORDS = new Set([
  "12345678901234",
  "123456789012345",
  "password123456",
  "password1234567",
  "admin123456789",
  "administrator1",
  "qwertyuiop1234",
  "letmein1234567",
  "welcome1234567",
  "changeme123456",
  "radhikaevents1",
  "radhikaevents123",
  "iloveyou123456",
  "00000000000000",
  "11111111111111",
  "aaaaaaaaaaaaaa"
]);

/**
 * Check HaveIBeenPwned k-anonymity range API (only sends first 5 chars of SHA-1 hash).
 * Falls back gracefully if offline/unreachable.
 */
async function isBreachedViaHibp(password: string): Promise<boolean> {
  const sha1 = crypto.createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      signal: AbortSignal.timeout(2000),
      headers: { "Add-Padding": "true" }
    });
    if (!res.ok) return false;
    const text = await res.text();
    for (const line of text.split(/\r?\n/)) {
      const [hashSuffix, countStr] = line.split(":");
      if (hashSuffix?.trim().toUpperCase() === suffix && Number(countStr?.trim()) > 0) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function validatePasswordPolicy(
  password: string,
  email?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.` };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: `Password must not exceed ${MAX_PASSWORD_LENGTH} characters.` };
  }

  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    return { ok: false, error: "This password is too common. Choose a unique passphrase." };
  }

  if (email) {
    const normEmail = email.trim().toLowerCase();
    const localPart = normEmail.split("@")[0] ?? "";
    if (normEmail && lower.includes(normEmail)) {
      return { ok: false, error: "Password must not contain your email address." };
    }
    if (localPart.length >= 4 && lower.includes(localPart)) {
      return { ok: false, error: "Password must not contain your email username." };
    }
  }

  if (await isBreachedViaHibp(password)) {
    return { ok: false, error: "This password has appeared in a known data breach. Choose another." };
  }

  return { ok: true };
}

/**
 * Equalize timing between unknown-user and wrong-password login attempts.
 */
export function equalizeTimingDummyWork(): void {
  const salt = crypto.randomBytes(16);
  crypto.scryptSync("dummy-timing-equalizer-password", salt, 32, { N: 16384, r: 8, p: 1 });
}
