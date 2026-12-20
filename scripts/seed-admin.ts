/**
 * Idempotent admin seeding script.
 * Reads ADMIN_EMAIL and ADMIN_PASSWORD from environment variables (or .env.local).
 * Never prints or commits credentials.
 *
 * Usage:
 *   $env:ADMIN_EMAIL="admin@example.com"
 *   $env:ADMIN_PASSWORD="a-very-strong-unique-passphrase"
 *   node --experimental-strip-types scripts/seed-admin.ts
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
    console.error("Refusing to run seed-admin in production without --confirm-production.");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!url || !serviceKey) {
    console.error("Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
    process.exit(1);
  }
  if (!email || !password) {
    console.error("Error: ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.");
    process.exit(1);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Error: ADMIN_EMAIL is not a valid email address.");
    process.exit(1);
  }

  const policy = await validatePasswordPolicy(password, email);
  if (!policy.ok) {
    console.error(`Error: Weak password rejected — ${policy.error}`);
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // Idempotency check: if admin already exists in admin_users, do nothing.
  const { data: existingAdmin, error: checkErr } = await supabase
    .from("admin_users")
    .select("user_id, role")
    .eq("email", email)
    .maybeSingle();

  if (checkErr) {
    console.error("Error checking existing admin:", checkErr.message);
    process.exit(1);
  }
  if (existingAdmin) {
    console.log("Admin already exists. Skipping (idempotent no-op).");
    return;
  }

  const { data: listData, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listError) {
    console.error("Error listing auth users:", listError.message);
    process.exit(1);
  }

  const existingAuthUser = listData.users.find((u) => u.email?.toLowerCase() === email);
  let userId: string;

  if (existingAuthUser) {
    userId = existingAuthUser.id;
  } else {
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: "super_admin" }
    });
    if (createErr || !created.user) {
      console.error("Error creating auth user:", createErr?.message);
      process.exit(1);
    }
    userId = created.user.id;
  }

  const { error: insertErr } = await supabase.from("admin_users").insert({
    user_id: userId,
    email,
    role: "super_admin",
    is_active: true,
    must_change_password: true
  });

  if (insertErr) {
    console.error("Error inserting admin_users row:", insertErr.message);
    process.exit(1);
  }

  console.log("Success: super_admin seeded with must_change_password = true.");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
