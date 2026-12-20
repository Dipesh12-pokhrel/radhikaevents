/**
 * Local-only CLI admin password recovery script (never exposed over HTTP).
 * Reads ADMIN_EMAIL and ADMIN_PASSWORD from env vars (or .env.local),
 * enforces the strong password policy, sets must_change_password = true,
 * revokes all active admin sessions, and logs an audit entry.
 *
 * Usage:
 *   $env:ADMIN_EMAIL="admin@example.com"
 *   $env:ADMIN_PASSWORD="a-new-very-strong-unique-passphrase"
 *   node --experimental-strip-types scripts/reset-admin-password.ts
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { validatePasswordPolicy } from "../lib/security/password.ts";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();

  const isProduction = process.env.NODE_ENV === "production" || process.argv.includes("--production");
  if (isProduction && !process.argv.includes("--confirm-production")) {
    console.error("Refusing to run reset-admin-password in production without --confirm-production.");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const newPassword = process.env.ADMIN_PASSWORD;

  if (!url || !serviceKey) {
    console.error("Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
    process.exit(1);
  }
  if (!email || !newPassword) {
    console.error("Error: ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.");
    process.exit(1);
  }

  const policy = await validatePasswordPolicy(newPassword, email);
  if (!policy.ok) {
    console.error(`Error: Weak password rejected — ${policy.error}`);
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: adminRow, error: findErr } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("email", email)
    .maybeSingle();

  if (findErr || !adminRow) {
    console.error("Error: Admin account not found.");
    process.exit(1);
  }

  const { error: updateAuthErr } = await supabase.auth.admin.updateUserById(adminRow.user_id, {
    password: newPassword
  });
  if (updateAuthErr) {
    console.error("Error updating auth password:", updateAuthErr.message);
    process.exit(1);
  }

  await supabase
    .from("admin_users")
    .update({
      must_change_password: true,
      password_changed_at: new Date().toISOString()
    })
    .eq("user_id", adminRow.user_id);

  // Revoke all server-side sessions for this admin
  await supabase
    .from("admin_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", adminRow.user_id)
    .is("revoked_at", null);

  await supabase.from("admin_audit_log").insert({
    actor_id: adminRow.user_id,
    action: "admin_password_reset_cli",
    entity: "admin_users",
    entity_id: adminRow.user_id
  });

  console.log("Success: Admin password reset, sessions revoked, must_change_password = true.");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
