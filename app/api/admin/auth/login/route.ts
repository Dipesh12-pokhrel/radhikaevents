import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";
import { verifyCsrf } from "@/lib/security/csrf";
import { getClientIp, hashIdentifier, readJsonBodyWithLimit } from "@/lib/security/request";
import { checkAndIncrementRateLimit, clearRateLimit } from "@/lib/security/rate-limit";
import { equalizeTimingDummyWork } from "@/lib/security/password";
import { createAdminSession, setAdminSessionCookie, summarizeUserAgent } from "@/lib/security/session";
import { logAdminAudit } from "@/lib/security/audit";

const GENERIC_LOGIN_ERROR = "Invalid email or password.";

const LoginSchema = z
  .object({
    email: z.string().trim().min(5).max(254).email(),
    password: z.string().min(1).max(128),
    website: z.string().max(200).optional(),
    turnstileToken: z.string().max(4096).optional()
  })
  .strict();

async function verifyTurnstileIfEnabled(token: string | undefined, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  if (!token || !token.trim()) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      signal: AbortSignal.timeout(3000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token.trim(), remoteip: ip })
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

async function maybeSendNewDeviceAlert(userId: string, email: string, userAgentSummary: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  const toEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  if (!apiKey || !fromEmail || !toEmail) return;

  try {
    const service = createSupabaseServiceClient();
    const uaHash = hashIdentifier(userAgentSummary);
    const { count } = await service
      .from("admin_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("user_agent_hash", uaHash);

    if ((count ?? 0) > 1) return; // Known device

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(2500),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: "Security Alert: Admin sign-in from a new device",
        text: `An admin sign-in occurred for ${email} from device: ${userAgentSummary} at ${new Date().toISOString()}. If this was not you, sign out all devices immediately.`
      })
    });
  } catch {
    // Non-blocking alert
  }
}

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  if (!getSupabaseConfig() || !getSupabaseServiceConfig()) {
    return NextResponse.json({ error: "Authentication is not configured." }, { status: 503 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415 });
  }

  const parsed = await readJsonBodyWithLimit(request, 4096);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const validated = LoginSchema.safeParse(parsed.data);
  if (!validated.success) {
    equalizeTimingDummyWork();
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  // Honeypot check
  if (validated.data.website && validated.data.website.trim().length > 0) {
    equalizeTimingDummyWork();
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  const email = validated.data.email.toLowerCase();
  const password = validated.data.password;
  const ip = getClientIp(request);

  if (!(await verifyTurnstileIfEnabled(validated.data.turnstileToken, ip))) {
    equalizeTimingDummyWork();
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  // Atomic persistent throttling: per IP, per account, and per IP+account
  const [ipLimit, acctLimit, pairLimit] = await Promise.all([
    checkAndIncrementRateLimit({
      scope: "login_ip",
      identifier: ip,
      maxAttempts: 10,
      windowSeconds: 900,
      lockoutBaseSeconds: 15,
      maxLockoutSeconds: 900
    }),
    checkAndIncrementRateLimit({
      scope: "login_acct",
      identifier: email,
      maxAttempts: 5,
      windowSeconds: 900,
      lockoutBaseSeconds: 30,
      maxLockoutSeconds: 900
    }),
    checkAndIncrementRateLimit({
      scope: "login_pair",
      identifier: `${ip}:${email}`,
      maxAttempts: 5,
      windowSeconds: 900,
      lockoutBaseSeconds: 30,
      maxLockoutSeconds: 900
    })
  ]);

  if (!ipLimit.allowed || !acctLimit.allowed || !pairLimit.allowed) {
    equalizeTimingDummyWork();
    if (ipLimit.justLocked || acctLimit.justLocked || pairLimit.justLocked) {
      await logAdminAudit({ actorId: null, action: "admin_login_locked", entity: "auth", entityId: null });
    }
    // Locked-account response must look identical to wrong password
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: authData, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (signInError || !authData.user) {
    equalizeTimingDummyWork();
    await logAdminAudit({ actorId: null, action: "admin_login_failed", entity: "auth", entityId: null });
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  const service = createSupabaseServiceClient();
  const { data: adminRow, error: roleError } = await service
    .from("admin_users")
    .select("role, is_active, must_change_password")
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (roleError || !adminRow || adminRow.role !== "super_admin" || !adminRow.is_active) {
    await supabase.auth.signOut();
    await logAdminAudit({
      actorId: authData.user.id,
      action: "admin_login_failed",
      entity: "auth",
      entityId: authData.user.id
    });
    return NextResponse.json({ error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  // Create new server-side session (anti-fixation) and set HttpOnly cookie
  const uaSummary = summarizeUserAgent(request.headers.get("user-agent"));
  const { rawToken, sessionId, expiresAt } = await createAdminSession({
    userId: authData.user.id,
    userAgent: request.headers.get("user-agent")
  });
  await setAdminSessionCookie(rawToken, expiresAt);

  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const mfaEnrolled = aalData?.nextLevel === "aal2";
  const mfaVerified = aalData?.currentLevel === "aal2";

  await Promise.all([
    clearRateLimit("login_acct", email),
    clearRateLimit("login_pair", `${ip}:${email}`),
    logAdminAudit({
      actorId: authData.user.id,
      action: "admin_login_success",
      entity: "admin_sessions",
      entityId: sessionId
    }),
    maybeSendNewDeviceAlert(authData.user.id, email, uaSummary)
  ]);

  return NextResponse.json({
    ok: true,
    mustChangePassword: Boolean(adminRow.must_change_password),
    mfaEnrolled,
    mfaVerified
  });
}
