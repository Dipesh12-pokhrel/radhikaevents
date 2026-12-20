/**
 * Secure one-time super_admin provisioning script.
 * Usage:
 *   $env:NEXT_PUBLIC_SUPABASE_URL="https://..."
 *   $env:SUPABASE_SERVICE_ROLE_KEY="..."
 *   node --experimental-strip-types scripts/create-admin.ts
 *
 * Credentials can be provided via ADMIN_EMAIL / ADMIN_PASSWORD env vars
 * or entered interactively at the prompt. Never commit credentials.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { createClient } from "@supabase/supabase-js";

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
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    console.error("Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  try {
    const emailInput = process.env.ADMIN_EMAIL?.trim() || (await rl.question("Super Admin Email: ")).trim();
    const passwordInput = process.env.ADMIN_PASSWORD || (await rl.question("Super Admin Password (min 12 chars): "));

    const email = emailInput.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      console.error("Error: Invalid email address.");
      process.exit(1);
    }
    if (passwordInput.length < 12) {
      console.error("Error: Password must be at least 12 characters.");
      process.exit(1);
    }

    const supabase = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: listData, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (listError) {
      console.error("Error listing auth users:", listError.message);
      process.exit(1);
    }

    const existingUser = listData.users.find((u) => u.email?.toLowerCase() === email);
    let userId: string;

    if (existingUser) {
      const { data: updated, error: updateErr } = await supabase.auth.admin.updateUserById(existingUser.id, {
        password: passwordInput,
        email_confirm: true,
        app_metadata: { ...(existingUser.app_metadata ?? {}), role: "super_admin" }
      });
      if (updateErr || !updated.user) {
        console.error("Error updating auth user:", updateErr?.message);
        process.exit(1);
      }
      userId = updated.user.id;
      console.log(`Updated existing auth user: ${userId}`);
    } else {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email,
        password: passwordInput,
        email_confirm: true,
        app_metadata: { role: "super_admin" }
      });
      if (createErr || !created.user) {
        console.error("Error creating auth user:", createErr?.message);
        process.exit(1);
      }
      userId = created.user.id;
      console.log(`Created auth user: ${userId}`);
    }

    const { error: upsertErr } = await supabase.from("admin_users").upsert(
      {
        user_id: userId,
        email,
        role: "super_admin"
      },
      { onConflict: "user_id" }
    );

    if (upsertErr) {
      console.error("Error upserting admin_users row:", upsertErr.message);
      process.exit(1);
    }

    console.log("Success: super_admin provisioned. Enroll MFA on first sign-in at /admin.");
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
