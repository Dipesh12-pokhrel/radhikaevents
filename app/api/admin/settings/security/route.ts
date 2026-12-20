import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { clearAdminSessionCookie, revokeAllUserSessions } from "@/lib/security/session";
import { logAdminAudit } from "@/lib/security/audit";

const SecurityActionSchema = z
  .object({
    action: z.literal("sign_out_all")
  })
  .strict();

export async function GET() {
  const access = await requireAdminAccess();
  if (!access.admin) {
    return NextResponse.json({ error: access.error, code: access.code }, { status: access.status });
  }

  const service = createSupabaseServiceClient();
  const [sessionsRes, auditRes] = await Promise.all([
    service
      .from("admin_sessions")
      .select("id, user_agent_summary, created_at, last_active_at, expires_at")
      .eq("user_id", access.admin.user.id)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("last_active_at", { ascending: false })
      .limit(20),
    service
      .from("admin_audit_log")
      .select("id, action, entity, entity_id, created_at, metadata")
      .order("created_at", { ascending: false })
      .limit(30)
  ]);

  return NextResponse.json({
    currentSessionId: access.admin.session.id,
    activeSessions: sessionsRes.data ?? [],
    auditLogs: auditRes.data ?? []
  });
}

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) {
    return NextResponse.json({ error: access.error, code: access.code }, { status: access.status });
  }

  const parsed = await readJsonBodyWithLimit(request, 2048);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const validated = SecurityActionSchema.safeParse(parsed.data);
  if (!validated.success) {
    return NextResponse.json({ error: "Invalid security action." }, { status: 400 });
  }

  await revokeAllUserSessions(access.admin.user.id);
  await clearAdminSessionCookie();
  await access.admin.supabase.auth.signOut({ scope: "global" });

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "admin_sessions_revoked_all",
    entity: "admin_sessions",
    entityId: access.admin.user.id
  });

  return NextResponse.json({ ok: true });
}
