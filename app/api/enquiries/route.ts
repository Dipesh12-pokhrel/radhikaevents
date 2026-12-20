import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";
import { getClientIp, readJsonBodyWithLimit } from "@/lib/security/request";
import { checkRateLimit, recordRateLimitHit } from "@/lib/security/rate-limit";
import { sendEnquiryNotificationEmail } from "@/lib/email/resend";

type EnquiryInput = Record<string, unknown>;

const MIN_FORM_FILL_MS = 1500;

function stringValue(value: unknown, maxLength: number) {
  if (typeof value !== "string") return "";
  const text = value.replace(/[\r\n]+/g, " ").trim();
  return text.length <= maxLength ? text : "";
}

function multilineValue(value: unknown, maxLength: number) {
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

async function verifyTurnstileIfEnabled(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true; // Off by default unless configured
  if (typeof token !== "string" || !token.trim()) return false;

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token.trim(), remoteip: ip })
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!getSupabaseConfig() || !getSupabaseServiceConfig()) {
    return NextResponse.json(
      { error: "Enquiry submission is not configured yet. Please contact us by email or WhatsApp." },
      { status: 503 }
    );
  }

  const parsed = await readJsonBodyWithLimit(request, 16384);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  const body = parsed.data;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Please submit a valid enquiry form." }, { status: 400 });
  }
  const input = body as EnquiryInput;

  // Honeypot check
  if (stringValue(input.website, 200)) {
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  // Minimum form-fill time check
  const loadedAt = Number(input._form_loaded_at ?? 0);
  if (Number.isFinite(loadedAt) && loadedAt > 0 && Date.now() - loadedAt < MIN_FORM_FILL_MS) {
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  const ip = getClientIp(request);

  // Persistent per-IP and global rate limiting
  const [ipLimit, globalLimit] = await Promise.all([
    checkRateLimit({
      scope: "enquiry_ip",
      identifier: ip,
      maxAttempts: 5,
      windowSeconds: 900
    }),
    checkRateLimit({
      scope: "enquiry_global",
      identifier: "all",
      maxAttempts: 60,
      windowSeconds: 900
    })
  ]);

  if (!ipLimit.allowed || !globalLimit.allowed) {
    const retryAfter = Math.max(ipLimit.retryAfterSeconds, globalLimit.retryAfterSeconds);
    return NextResponse.json(
      { error: "Too many enquiries submitted. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  const turnstileOk = await verifyTurnstileIfEnabled(input["cf-turnstile-response"], ip);
  if (!turnstileOk) {
    return NextResponse.json({ error: "Bot verification failed. Please refresh and try again." }, { status: 400 });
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
  const requirements = multilineValue(input.requirements, 5000);

  if (
    fullName.length < 2 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    phone.length < 7 ||
    eventType.length < 2
  ) {
    return NextResponse.json(
      { error: "Please enter your name, a valid email, phone number, and event type." },
      { status: 400 }
    );
  }
  if (expectedGuests === undefined || budget === undefined) {
    return NextResponse.json({ error: "Guest count and budget must be valid non-negative numbers." }, { status: 400 });
  }
  const parsedEventDate = eventDate ? new Date(`${eventDate}T00:00:00Z`) : null;
  if (
    eventDate &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
      !parsedEventDate ||
      Number.isNaN(parsedEventDate.getTime()) ||
      parsedEventDate.toISOString().slice(0, 10) !== eventDate)
  ) {
    return NextResponse.json({ error: "Please enter a valid event date." }, { status: 400 });
  }

  await Promise.all([
    recordRateLimitHit({ scope: "enquiry_ip", identifier: ip, maxAttempts: 5, windowSeconds: 900 }),
    recordRateLimitHit({ scope: "enquiry_global", identifier: "all", maxAttempts: 60, windowSeconds: 900 })
  ]);

  const idempotencyKey = `enq-${crypto.randomUUID()}`;
  const serviceClient = createSupabaseServiceClient();

  const { data: saved, error: insertErr } = await serviceClient
    .from("enquiries")
    .insert({
      full_name: fullName,
      email,
      phone,
      event_type: eventType,
      event_date: eventDate || null,
      expected_guests: expectedGuests,
      location: location || null,
      estimated_budget_npr: budget,
      requirements: requirements || null,
      idempotency_key: idempotencyKey,
      email_status: "pending",
      email_attempts: 0
    })
    .select(
      "id, full_name, email, phone, event_type, event_date, expected_guests, location, estimated_budget_npr, requirements, idempotency_key"
    )
    .single();

  if (insertErr || !saved) {
    console.error("Could not save event enquiry:", insertErr?.message);
    return NextResponse.json(
      { error: "We couldn't save your enquiry. Please try again or contact us directly." },
      { status: 503 }
    );
  }

  const emailResult = await sendEnquiryNotificationEmail(
    {
      ...saved,
      idempotency_key: saved.idempotency_key || idempotencyKey
    },
    3
  );

  await serviceClient
    .from("enquiries")
    .update({
      email_status: emailResult.ok ? "sent" : "failed",
      email_attempts: emailResult.attempts,
      email_last_error: emailResult.error
    })
    .eq("id", saved.id);

  return NextResponse.json({ ok: true }, { status: 201 });
}
