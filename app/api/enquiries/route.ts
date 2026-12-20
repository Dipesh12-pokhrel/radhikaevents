import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type EnquiryInput = Record<string, unknown>;

function stringValue(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  return text.length <= maxLength ? text : "";
}

function optionalInteger(value: unknown, maximum: number, minimum = 0) {
  if (value === "" || value === null || value === undefined) return null;
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return undefined;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < minimum || number > maximum) return undefined;
  return number;
}

function validTextLength(value: unknown, maximum: number) {
  return value === undefined || value === null || (typeof value === "string" && value.trim().length <= maximum);
}

export async function POST(request: Request) {
  if (!getSupabaseConfig()) {
    return NextResponse.json({ error: "Enquiry submission is not configured yet. Please contact us by email or WhatsApp." }, { status: 503 });
  }

  let input: EnquiryInput;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Please submit a valid enquiry form." }, { status: 400 });
    }
    input = body as EnquiryInput;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return NextResponse.json({ error: "Please submit a valid enquiry form." }, { status: 400 });
  }

  if (stringValue(input.website, 200)) {
    return NextResponse.json({ ok: true }, { status: 201 });
  }
  const textFields: [unknown, number][] = [
    [input.full_name, 120],
    [input.email, 254],
    [input.phone, 40],
    [input.event_type, 80],
    [input.event_date, 10],
    [input.location, 200],
    [input.requirements, 5000]
  ];
  if (textFields.some(([value, maximum]) => !validTextLength(value, maximum))) {
    return NextResponse.json({ error: "One or more fields exceed the allowed length." }, { status: 400 });
  }

  const fullName = stringValue(input.full_name, 120);
  const email = stringValue(input.email, 254).toLowerCase();
  const phone = stringValue(input.phone, 40);
  const eventType = stringValue(input.event_type, 80);
  const eventDate = stringValue(input.event_date, 10);
  const expectedGuests = optionalInteger(input.expected_guests, 1000000, 1);
  const budget = optionalInteger(input.estimated_budget_npr, 100000000000);
  const location = stringValue(input.location, 200);
  const requirements = stringValue(input.requirements, 5000);

  if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 7 || eventType.length < 2) {
    return NextResponse.json({ error: "Please enter your name, a valid email, phone number, and event type." }, { status: 400 });
  }
  if (expectedGuests === undefined || budget === undefined) {
    return NextResponse.json({ error: "Guest count and budget must be valid non-negative numbers." }, { status: 400 });
  }
  const parsedEventDate = eventDate ? new Date(`${eventDate}T00:00:00Z`) : null;
  if (eventDate && (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !parsedEventDate || Number.isNaN(parsedEventDate.getTime()) || parsedEventDate.toISOString().slice(0, 10) !== eventDate)) {
    return NextResponse.json({ error: "Please enter a valid event date." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("enquiries").insert({
    full_name: fullName,
    email,
    phone,
    event_type: eventType,
    event_date: eventDate || null,
    expected_guests: expectedGuests,
    location: location || null,
    estimated_budget_npr: budget,
    requirements: requirements || null
  });

  if (error) {
    console.error("Could not save event enquiry:", error.message);
    return NextResponse.json({ error: "We couldn't save your enquiry. Please try again or contact us directly." }, { status: 503 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
