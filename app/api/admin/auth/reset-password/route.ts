import { NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { requireAdminAccess } from "@/lib/supabase/require-admin";

export async function POST(request: Request) {
  const csrf = verifyCsrf(request);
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
  const password = body && typeof body === "object" && !Array.isArray(body) ? body.password : null;

  if (typeof password !== "string" || password.length < 12 || password.length > 256) {
    return NextResponse.json({ error: "Password must be between 12 and 256 characters." }, { status: 400 });
  }

  const { error } = await access.admin.supabase.auth.updateUser({ password });
  if (error) {
    return NextResponse.json({ error: "Unable to update password. Request a new reset link." }, { status: 400 });
  }

  return NextResponse.json({ ok: true, mfaVerified: access.admin.mfaVerified });
}
