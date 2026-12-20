import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyCsrf } from "@/lib/security/csrf";
import { getClientIp, readJsonBodyWithLimit } from "@/lib/security/request";
import { checkRateLimit, clearRateLimit, recordRateLimitHit } from "@/lib/security/rate-limit";
import { logAdminAudit } from "@/lib/security/audit";

const GENERIC_LOGIN_ERROR = "Invalid email or password.";

export async function POST(request: Request) {
  const csrf = verifyCsrf(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  if (!getSupabaseConfig()) {
    return NextResponse.json({ error: "Authentication is not configured." }, { status: 503 });
  }

  const parsed = await readJsonBodyWithLimit(request, 4096);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const body = parsed.data;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 400 });
  }

  const rawEmail = (body as Record<string, unknown>).email;
  const rawPassword = (body as Record<string, unknown>).password;

  if (
    typeof rawEmail !== "string" ||
    typeof rawPassword !== "string" ||
    rawEmail.trim().length < 5 ||
    rawEmail.trim().length > 254 ||
    rawPassword.length < 1 ||
    rawPassword.length > 256
  ) {
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 400 });
  }

  const email = rawEmail.trim().toLowerCase();
  const ip = getClientIp(request);

  const [ipLimit, accountLimit] = await Promise.all([
    checkRateLimit({
      scope: "admin_login_ip",
      identifier: ip,
      maxAttempts: 10,
      windowSeconds: 900,
      lockoutBaseSeconds: 300,
      maxLockoutSeconds: 3600
    }),
    checkRateLimit({
      scope: "admin_login_email",
      identifier: email,
      maxAttempts: 5,
      windowSeconds: 900,
      lockoutBaseSeconds: 300,
      maxLockoutSeconds: 3600
    })
  ]);

  if (!ipLimit.allowed || !accountLimit.allowed) {
    const retryAfter = Math.max(ipLimit.retryAfterSeconds, accountLimit.retryAfterSeconds);
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: authData, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password: rawPassword
  });

  if (signInError || !authData.user) {
    await Promise.all([
      recordRateLimitHit({
        scope: "admin_login_ip",
        identifier: ip,
        maxAttempts: 10,
        windowSeconds: 900,
        lockoutBaseSeconds: 300,
        maxLockoutSeconds: 3600
      }),
      recordRateLimitHit({
        scope: "admin_login_email",
        identifier: email,
        maxAttempts: 5,
        windowSeconds: 900,
        lockoutBaseSeconds: 300,
        maxLockoutSeconds: 3600
      }),
      logAdminAudit({ actorId: null, action: "admin_login_failed", entity: "auth", entityId: null })
    ]);
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  const { data: adminRow, error: roleError } = await supabase
    .from("admin_users")
    .select("role")
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (roleError || !adminRow || adminRow.role !== "super_admin") {
    await supabase.auth.signOut();
    await Promise.all([
      recordRateLimitHit({
        scope: "admin_login_ip",
        identifier: ip,
        maxAttempts: 10,
        windowSeconds: 900,
        lockoutBaseSeconds: 300,
        maxLockoutSeconds: 3600
      }),
      recordRateLimitHit({
        scope: "admin_login_email",
        identifier: email,
        maxAttempts: 5,
        windowSeconds: 900,
        lockoutBaseSeconds: 300,
        maxLockoutSeconds: 3600
      }),
      logAdminAudit({ actorId: authData.user.id, action: "admin_login_failed", entity: "auth", entityId: authData.user.id })
    ]);
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const mfaEnrolled = aalData?.nextLevel === "aal2";
  const mfaVerified = aalData?.currentLevel === "aal2";

  await Promise.all([
    clearRateLimit("admin_login_email", email),
    logAdminAudit({
      actorId: authData.user.id,
      action: "admin_login_success",
      entity: "auth",
      entityId: authData.user.id
    })
  ]);

  return NextResponse.json({
    ok: true,
    mfaEnrolled,
    mfaVerified
  });
}
