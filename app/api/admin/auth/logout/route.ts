import { NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/security/csrf";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { clearAdminSessionCookie, revokeCurrentAdminSession } from "@/lib/security/session";
import { logAdminAudit } from "@/lib/security/audit";

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  if (!getSupabaseConfig()) {
    await clearAdminSessionCookie();
    return NextResponse.json({ ok: true });
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id ?? null;

  await revokeCurrentAdminSession();
  await clearAdminSessionCookie();
  await supabase.auth.signOut();

  if (userId) {
    await logAdminAudit({
      actorId: userId,
      action: "admin_logout",
      entity: "auth",
      entityId: userId
    });
  }

  return NextResponse.json({ ok: true });
}
