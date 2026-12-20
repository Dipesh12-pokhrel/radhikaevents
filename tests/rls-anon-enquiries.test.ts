import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function loadEnvLocal(): Record<string, string> {
  const envPath = path.join(process.cwd(), ".env.local");
  const vars: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return vars;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      vars[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return vars;
}

const localEnv = loadEnvLocal();
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || localEnv.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || localEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

test("Direct Supabase REST INSERT into enquiries with anon key is rejected", async (t) => {
  if (process.env.RUN_LIVE_TESTS !== "1" || !supabaseUrl || !anonKey) {
    t.skip("Set RUN_LIVE_TESTS=1 with .env.local to run live Supabase REST RLS test");
    return;
  }

  const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/enquiries`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify({
      full_name: "RLS Test User",
      email: "rls-test@example.com",
      phone: "9800000000",
      event_type: "Wedding"
    })
  });

  assert.ok(
    response.status === 401 || response.status === 403,
    `Expected 401 or 403 from Supabase REST when anon INSERT is revoked, got ${response.status}`
  );
});
