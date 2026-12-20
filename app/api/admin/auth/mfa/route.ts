import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { logAdminAudit } from "@/lib/security/audit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const access = await requireAdminAccess({ allowUnverifiedMfa: true });
  if (!access.admin) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data, error } = await access.admin.supabase.auth.mfa.listFactors();
  if (error) {
    return NextResponse.json({ error: "Unable to load MFA factors." }, { status: 503 });
  }

  const verifiedTotp = (data?.totp ?? []).filter((f) => f.status === "verified");
  return NextResponse.json({
    mfaVerified: access.admin.mfaVerified,
    mfaEnrolled: verifiedTotp.length > 0,
    factors: verifiedTotp.map((f) => ({
      id: f.id,
      friendlyName: f.friendly_name ?? "Authenticator",
      createdAt: f.created_at
    }))
  });
}

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  const access = await requireAdminAccess({ allowUnverifiedMfa: true });
  if (!access.admin) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const parsed = await readJsonBodyWithLimit(request, 4096);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const body = parsed.data as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.action === "enroll") {
    const { data, error } = await access.admin.supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Radhika Admin Authenticator"
    });
    if (error || !data) {
      return NextResponse.json({ error: "Could not start MFA enrollment." }, { status: 400 });
    }
    await logAdminAudit({
      actorId: access.admin.user.id,
      action: "admin_mfa_enrolled",
      entity: "auth",
      entityId: data.id
    });
    return NextResponse.json({
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
      uri: data.totp.uri
    });
  }

  if (body.action === "verify") {
    const factorId = body.factorId;
    const code = body.code;
    if (typeof factorId !== "string" || !UUID_RE.test(factorId) || typeof code !== "string" || !/^\d{6}$/.test(code.trim())) {
      return NextResponse.json({ error: "Enter a valid 6-digit verification code." }, { status: 400 });
    }

    const { error } = await access.admin.supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: code.trim()
    });
    if (error) {
      return NextResponse.json({ error: "Invalid or expired verification code." }, { status: 401 });
    }

    await logAdminAudit({
      actorId: access.admin.user.id,
      action: "admin_mfa_verified",
      entity: "auth",
      entityId: factorId
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported MFA action." }, { status: 400 });
}
