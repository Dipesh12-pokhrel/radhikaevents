import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { logAdminAudit } from "@/lib/security/audit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const enquiryStatuses = new Set(["new", "read", "contacted", "in_discussion", "confirmed", "completed", "cancelled"]);

export async function GET(request: Request) {
  const access = await requireAdminAccess();
  if (!access.admin) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize") ?? 15) || 15));
  const q = (url.searchParams.get("q") ?? "").trim();
  const status = (url.searchParams.get("status") ?? "all").trim();

  let dbQuery = access.admin.supabase
    .from("enquiries")
    .select(
      "id, full_name, email, phone, event_type, event_date, expected_guests, location, estimated_budget_npr, requirements, status, admin_notes, email_status, email_attempts, email_last_error, created_at, updated_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false });

  if (status !== "all" && enquiryStatuses.has(status)) {
    dbQuery = dbQuery.eq("status", status);
  }
  if (q) {
    const safeQ = q.replace(/[%_,()]/g, "");
    if (safeQ) {
      dbQuery = dbQuery.or(
        `full_name.ilike.%${safeQ}%,email.ilike.%${safeQ}%,phone.ilike.%${safeQ}%,event_type.ilike.%${safeQ}%`
      );
    }
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  dbQuery = dbQuery.range(from, to);

  const { data, count, error } = await dbQuery;
  if (error) {
    console.error("Could not load event enquiries:", error.message);
    return NextResponse.json({ error: "Enquiries could not be loaded." }, { status: 503 });
  }

  return NextResponse.json({
    enquiries: data ?? [],
    total: count ?? 0,
    page,
    pageSize
  });
}

export async function PATCH(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  const parsed = await readJsonBodyWithLimit(request, 16384);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const body = parsed.data as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (typeof body.id !== "string" || !UUID_RE.test(body.id)) {
    return NextResponse.json({ error: "A valid enquiry ID is required." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  let auditAction: "enquiry_status_updated" | "enquiry_notes_updated" = "enquiry_status_updated";

  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !enquiryStatuses.has(body.status)) {
      return NextResponse.json({ error: "Invalid enquiry status." }, { status: 400 });
    }
    updates.status = body.status;
  }

  if (body.admin_notes !== undefined) {
    if (body.admin_notes !== null && (typeof body.admin_notes !== "string" || body.admin_notes.length > 5000)) {
      return NextResponse.json({ error: "Admin notes cannot exceed 5000 characters." }, { status: 400 });
    }
    updates.admin_notes = typeof body.admin_notes === "string" ? body.admin_notes.trim() || null : null;
    if (body.status === undefined) auditAction = "enquiry_notes_updated";
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update." }, { status: 400 });
  }

  const { data, error } = await access.admin.supabase
    .from("enquiries")
    .update(updates)
    .eq("id", body.id)
    .select("id, status, admin_notes, updated_at")
    .maybeSingle();

  if (error) {
    console.error("Could not update event enquiry:", error.message);
    return NextResponse.json({ error: "The enquiry could not be updated." }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: auditAction,
    entity: "enquiries",
    entityId: data.id
  });

  return NextResponse.json({ enquiry: data });
}

export async function DELETE(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "A valid enquiry ID is required." }, { status: 400 });
  }

  const { error, count } = await access.admin.supabase
    .from("enquiries")
    .delete({ count: "exact" })
    .eq("id", id);

  if (error) {
    console.error("Could not delete enquiry:", error.message);
    return NextResponse.json({ error: "Enquiry could not be deleted." }, { status: 503 });
  }
  if (!count) {
    return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
  }

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "enquiry_deleted",
    entity: "enquiries",
    entityId: id
  });

  return NextResponse.json({ ok: true });
}
