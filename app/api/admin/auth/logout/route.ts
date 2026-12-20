import { NextResponse } from "next/server";
import { verifyCsrf } from "@/lib/security/csrf";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { logAdminAudit } from "@/lib/security/audit";

export async function POST(request: Request) {
  const csrf = verifyCsrf(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  if (!getSupabaseConfig()) {
    return NextResponse.json({ ok: true });
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id ?? null;

  const { error } = await supabase.auth.signOut();
  if (error) {
    return NextResponse.json({ error: "Unable to sign out." }, { status: 500 });
  }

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
