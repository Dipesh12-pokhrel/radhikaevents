import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";

const enquiryStatuses = new Set(["new", "read", "contacted", "in_discussion", "confirmed", "completed", "cancelled"]);

async function authorizedAdmin(request?: Request) {
  if (request) {
    const csrf = verifyCsrf(request);
    if (!csrf.ok) return { response: NextResponse.json({ error: csrf.error }, { status: 403 }) };
  }
  const access = await requireAdminAccess();
  if (!access.admin) return { response: NextResponse.json({ error: access.error }, { status: access.status }) };
  return { admin: access.admin };
}

export async function GET() {
  const access = await authorizedAdmin();
  if ("response" in access) return access.response;

  const { data, error } = await access.admin.supabase
    .from("enquiries")
    .select("id, full_name, email, phone, event_type, event_date, expected_guests, location, estimated_budget_npr, requirements, status, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("Could not load event enquiries:", error.message);
    return NextResponse.json({ error: "Enquiries could not be loaded." }, { status: 503 });
  }

  return NextResponse.json({ enquiries: data });
}

export async function PATCH(request: Request) {
  const access = await authorizedAdmin(request);
  if ("response" in access) return access.response;

  let input: unknown;
  try {
    input = await request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const body = input as Record<string, unknown>;
  if (typeof body.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(body.id) || typeof body.status !== "string" || !enquiryStatuses.has(body.status)) {
    return NextResponse.json({ error: "A valid enquiry ID and status are required." }, { status: 400 });
  }

  const { data, error } = await access.admin.supabase
    .from("enquiries")
    .update({ status: body.status })
    .eq("id", body.id)
    .select("id, status")
    .maybeSingle();

  if (error) {
    console.error("Could not update event enquiry:", error.message);
    return NextResponse.json({ error: "The enquiry status could not be updated." }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });

  return NextResponse.json({ enquiry: data });
}
