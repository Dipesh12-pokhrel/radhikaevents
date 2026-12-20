import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { logAdminAudit } from "@/lib/security/audit";

const sections = new Set(["homepage", "about", "services", "gallery", "events", "partners", "testimonials"]);
const publicFields = "id, section, title, slug, summary, description, image_url, category, event_date, event_time, venue, published, sort_order, created_at, updated_at";

function validSection(value: string | null): value is string {
  return value !== null && sections.has(value);
}

function text(value: unknown, maximum: number) {
  if (typeof value !== "string") return "";
  const result = value.trim();
  return result.length <= maximum ? result : "";
}

function validFieldLengths(input: Record<string, unknown>) {
  const limits: [string, number][] = [
    ["title", 160], ["slug", 180], ["summary", 500], ["description", 10000],
    ["image_url", 2048], ["category", 100], ["event_time", 50], ["venue", 250], ["event_date", 10]
  ];
  return limits.every(([key, maximum]) => {
    const value = input[key];
    return value === undefined || value === null || (typeof value === "string" && value.trim().length <= maximum);
  });
}

function objectBody(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function buildContent(input: Record<string, unknown>, section: string) {
  if (!validFieldLengths(input)) return { error: "One or more content fields exceed the allowed length." } as const;
  const title = text(input.title, 160);
  const slugInput = text(input.slug, 180);
  const slug = (slugInput || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  const summary = text(input.summary, 500);
  const description = text(input.description, 10000);
  const imageUrl = text(input.image_url, 2048);
  const category = text(input.category, 100);
  const eventTime = text(input.event_time, 50);
  const venue = text(input.venue, 250);
  const eventDate = input.event_date === "" || input.event_date === null ? null : text(input.event_date, 10);
  const sortOrder = input.sort_order === undefined ? 0 : Number(input.sort_order);
  const published = input.published === undefined ? false : input.published;

  if (title.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return { error: "Enter a title and a lowercase slug using letters, numbers, and hyphens." } as const;
  if (typeof input.published !== "undefined" && typeof published !== "boolean") return { error: "Publication status is invalid." } as const;
  if (!Number.isSafeInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) return { error: "Sort order must be a whole number between 0 and 100000." } as const;
  if (imageUrl && !/^https?:\/\/\S+$/i.test(imageUrl)) return { error: "Image URL must start with http:// or https://." } as const;
  const parsedEventDate = eventDate ? new Date(`${eventDate}T00:00:00Z`) : null;
  if (eventDate && (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !parsedEventDate || Number.isNaN(parsedEventDate.getTime()) || parsedEventDate.toISOString().slice(0, 10) !== eventDate)) return { error: "Event date is invalid." } as const;
  if (section !== "events" && (eventDate || eventTime || venue)) return { error: "Event date, time, and venue are only available for events." } as const;

  return {
    value: {
      section,
      title,
      slug,
      summary: summary || null,
      description: description || null,
      image_url: imageUrl || null,
      category: category || null,
      event_date: section === "events" ? eventDate : null,
      event_time: section === "events" ? eventTime || null : null,
      venue: section === "events" ? venue || null : null,
      published,
      sort_order: sortOrder
    }
  } as const;
}

async function getSectionAccess(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) {
    return { response: NextResponse.json({ error: csrf.error }, { status: 403 }) };
  }
  const section = new URL(request.url).searchParams.get("section");
  if (!validSection(section)) {
    return { response: NextResponse.json({ error: "A supported content section is required." }, { status: 400 }) };
  }
  const access = await requireAdminAccess();
  if (!access.admin) {
    return { response: NextResponse.json({ error: access.error }, { status: access.status }) };
  }
  return { section, admin: access.admin };
}

export async function GET(request: Request) {
  const access = await getSectionAccess(request);
  if ("response" in access) return access.response;

  const { data, error } = await access.admin.supabase
    .from("content_items")
    .select(publicFields)
    .eq("section", access.section)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load content entries:", error.message);
    return NextResponse.json({ error: "Content could not be loaded. Confirm the database schema is installed." }, { status: 503 });
  }
  return NextResponse.json({ items: data });
}

export async function POST(request: Request) {
  const access = await getSectionAccess(request);
  if ("response" in access) return access.response;

  let input: Record<string, unknown> | null;
  try {
    input = objectBody(await request.json());
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!input) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  const content = buildContent(input, access.section);
  if ("error" in content) return NextResponse.json({ error: content.error }, { status: 400 });

  const { data, error } = await access.admin.supabase
    .from("content_items")
    .insert(content.value)
    .select(publicFields)
    .single();

  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "That slug is already in use in this section." }, { status: 409 });
    console.error("Could not create content entry:", error.message);
    return NextResponse.json({ error: "Content could not be saved." }, { status: 503 });
  }
  return NextResponse.json({ item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const access = await getSectionAccess(request);
  if ("response" in access) return access.response;

  let input: Record<string, unknown> | null;
  try {
    input = objectBody(await request.json());
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!input || typeof input.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(input.id)) {
    return NextResponse.json({ error: "A valid content ID is required." }, { status: 400 });
  }

  const content = buildContent(input, access.section);
  if ("error" in content) return NextResponse.json({ error: content.error }, { status: 400 });

  const { data, error } = await access.admin.supabase
    .from("content_items")
    .update(content.value)
    .eq("id", input.id)
    .eq("section", access.section)
    .select(publicFields)
    .maybeSingle();

  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "That slug is already in use in this section." }, { status: 409 });
    console.error("Could not update content entry:", error.message);
    return NextResponse.json({ error: "Content could not be updated." }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: "Content entry not found." }, { status: 404 });
  return NextResponse.json({ item: data });
}

export async function DELETE(request: Request) {
  const access = await getSectionAccess(request);
  if ("response" in access) return access.response;

  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) {
    return NextResponse.json({ error: "A valid content ID is required." }, { status: 400 });
  }

  const { error, count } = await access.admin.supabase
    .from("content_items")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("section", access.section);
  if (error) {
    console.error("Could not delete content entry:", error.message);
    return NextResponse.json({ error: "Content could not be deleted." }, { status: 503 });
  }
  if (!count) return NextResponse.json({ error: "Content entry not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
