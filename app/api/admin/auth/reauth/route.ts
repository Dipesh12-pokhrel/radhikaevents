import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { markSessionReauthenticated } from "@/lib/security/session";

const ReauthSchema = z
  .object({
    password: z.string().min(1).max(128)
  })
  .strict();

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) {
    return NextResponse.json({ error: access.error, code: access.code }, { status: access.status });
  }

  const parsed = await readJsonBodyWithLimit(request, 2048);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const validated = ReauthSchema.safeParse(parsed.data);
  if (!validated.success) {
    return NextResponse.json({ error: "Enter your current password." }, { status: 400 });
  }

  const email = access.admin.user.email;
  if (!email) {
    return NextResponse.json({ error: "Unable to verify account." }, { status: 400 });
  }

  const { error } = await access.admin.supabase.auth.signInWithPassword({
    email,
    password: validated.data.password
  });

  if (error) {
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }

  await markSessionReauthenticated(access.admin.session.id);
  return NextResponse.json({ ok: true });
}
