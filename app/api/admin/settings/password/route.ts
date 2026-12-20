import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { validatePasswordPolicy } from "@/lib/security/password";
import { revokeAllUserSessions } from "@/lib/security/session";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { logAdminAudit } from "@/lib/security/audit";

const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(14).max(128)
  })
  .strict();

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess({
    allowPasswordChangePending: true,
    allowUnverifiedMfa: true
  });
  if (!access.admin) {
    return NextResponse.json({ error: access.error, code: access.code }, { status: access.status });
  }

  const parsed = await readJsonBodyWithLimit(request, 4096);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const validated = ChangePasswordSchema.safeParse(parsed.data);
  if (!validated.success) {
    return NextResponse.json(
      { error: "Current password and a new password (14–128 characters) are required." },
      { status: 400 }
    );
  }

  const email = access.admin.user.email ?? "";
  const { error: verifyErr } = await access.admin.supabase.auth.signInWithPassword({
    email,
    password: validated.data.currentPassword
  });

  if (verifyErr) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
  }

  const policy = await validatePasswordPolicy(validated.data.newPassword, email);
  if (!policy.ok) {
    return NextResponse.json({ error: policy.error }, { status: 400 });
  }

  const { error: updateErr } = await access.admin.supabase.auth.updateUser({
    password: validated.data.newPassword
  });
  if (updateErr) {
    return NextResponse.json({ error: "Unable to update password." }, { status: 400 });
  }

  const service = createSupabaseServiceClient();
  await service
    .from("admin_users")
    .update({
      must_change_password: false,
      password_changed_at: new Date().toISOString()
    })
    .eq("user_id", access.admin.user.id);

  // Revoke all other active sessions
  await revokeAllUserSessions(access.admin.user.id, access.admin.session.id);
  await access.admin.supabase.auth.signOut({ scope: "others" });

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "admin_password_changed",
    entity: "admin_users",
    entityId: access.admin.user.id
  });

  return NextResponse.json({ ok: true, mfaVerified: access.admin.mfaVerified });
}
