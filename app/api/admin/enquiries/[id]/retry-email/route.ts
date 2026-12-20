import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { sendEnquiryNotificationEmail } from "@/lib/email/resend";
import { logAdminAudit } from "@/lib/security/audit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid enquiry ID." }, { status: 400 });
  }

  const { data: enquiry, error: fetchErr } = await access.admin.supabase
    .from("enquiries")
    .select(
      "id, full_name, email, phone, event_type, event_date, expected_guests, location, estimated_budget_npr, requirements, email_status, email_attempts, idempotency_key"
    )
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: "Unable to load enquiry." }, { status: 503 });
  }
  if (!enquiry) {
    return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
  }

  const idempotencyKey = enquiry.idempotency_key || `enquiry-${enquiry.id}-${crypto.randomUUID()}`;
  const result = await sendEnquiryNotificationEmail(
    {
      ...enquiry,
      idempotency_key: idempotencyKey
    },
    1
  );

  const nextAttempts = (enquiry.email_attempts ?? 0) + (result.attempts || 1);
  const nextStatus = result.ok ? "sent" : "failed";

  await access.admin.supabase
    .from("enquiries")
    .update({
      email_status: nextStatus,
      email_attempts: nextAttempts,
      email_last_error: result.error
    })
    .eq("id", enquiry.id);

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "enquiry_email_retried",
    entity: "enquiries",
    entityId: enquiry.id
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error || "Email delivery failed.",
        email_status: nextStatus,
        email_attempts: nextAttempts,
        email_last_error: result.error
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    email_status: nextStatus,
    email_attempts: nextAttempts,
    email_last_error: null
  });
}
