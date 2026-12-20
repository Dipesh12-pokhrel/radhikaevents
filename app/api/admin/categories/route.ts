import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { logAdminAudit } from "@/lib/security/audit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function GET() {
  const access = await requireAdminAccess();
  if (!access.admin) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const { data: categories, error } = await access.admin.supabase
    .from("categories")
    .select("id, name, slug, created_at, updated_at, photos(count)")
    .order("name", { ascending: true });

  if (error) {
    console.error("Failed to load categories:", error.message);
    return NextResponse.json({ error: "Categories could not be loaded." }, { status: 503 });
  }

  const formatted = (categories ?? []).map((cat) => {
    const countArr = (cat as unknown as { photos?: { count: number }[] }).photos;
    const photoCount = Array.isArray(countArr) && countArr[0] ? countArr[0].count : 0;
    return {
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      created_at: cat.created_at,
      updated_at: cat.updated_at,
      photo_count: photoCount
    };
  });

  return NextResponse.json({ categories: formatted });
}

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  const parsed = await readJsonBodyWithLimit(request, 4096);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const body = parsed.data as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const rawSlug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  const slug = rawSlug || toSlug(name);

  if (name.length < 1 || name.length > 80) {
    return NextResponse.json({ error: "Category name must be between 1 and 80 characters." }, { status: 400 });
  }
  if (!SLUG_RE.test(slug) || slug.length > 100) {
    return NextResponse.json({ error: "Slug must use lowercase letters, numbers, and hyphens." }, { status: 400 });
  }

  const { data, error } = await access.admin.supabase
    .from("categories")
    .insert({ name, slug })
    .select("id, name, slug, created_at, updated_at")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "A category with this name or slug already exists." }, { status: 409 });
    }
    console.error("Category insert failed:", error.message);
    return NextResponse.json({ error: "Category could not be created." }, { status: 503 });
  }

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "category_created",
    entity: "categories",
    entityId: data.id
  });

  return NextResponse.json({ category: { ...data, photo_count: 0 } }, { status: 201 });
}

export async function PATCH(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  const parsed = await readJsonBodyWithLimit(request, 4096);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const body = parsed.data as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const rawSlug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  const slug = rawSlug || toSlug(name);

  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "A valid category ID is required." }, { status: 400 });
  }
  if (name.length < 1 || name.length > 80) {
    return NextResponse.json({ error: "Category name must be between 1 and 80 characters." }, { status: 400 });
  }
  if (!SLUG_RE.test(slug) || slug.length > 100) {
    return NextResponse.json({ error: "Slug must use lowercase letters, numbers, and hyphens." }, { status: 400 });
  }

  const { data, error } = await access.admin.supabase
    .from("categories")
    .update({ name, slug })
    .eq("id", id)
    .select("id, name, slug, created_at, updated_at")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "A category with this name or slug already exists." }, { status: 409 });
    }
    console.error("Category update failed:", error.message);
    return NextResponse.json({ error: "Category could not be updated." }, { status: 503 });
  }
  if (!data) {
    return NextResponse.json({ error: "Category not found." }, { status: 404 });
  }

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "category_updated",
    entity: "categories",
    entityId: data.id
  });

  return NextResponse.json({ category: data });
}

export async function DELETE(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim() ?? "";
  const reassignTo = url.searchParams.get("reassignTo")?.trim() ?? "";

  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "A valid category ID is required." }, { status: 400 });
  }

  const { count, error: countErr } = await access.admin.supabase
    .from("photos")
    .select("id", { count: "exact", head: true })
    .eq("category_id", id);

  if (countErr) {
    return NextResponse.json({ error: "Unable to check category usage." }, { status: 503 });
  }

  const photoCount = count ?? 0;
  if (photoCount > 0) {
    if (!reassignTo || !UUID_RE.test(reassignTo) || reassignTo === id) {
      return NextResponse.json(
        {
          error: `This category is used by ${photoCount} photo(s). Reassign them to another category before deleting.`,
          photoCount
        },
        { status: 409 }
      );
    }

    if (!access.admin.session.isRecentlyReauthenticated) {
      return NextResponse.json(
        { error: "Please re-enter your password to reassign and delete a category in use.", code: "REAUTH_REQUIRED" },
        { status: 403 }
      );
    }

    const { data: targetCat } = await access.admin.supabase
      .from("categories")
      .select("id")
      .eq("id", reassignTo)
      .maybeSingle();

    if (!targetCat) {
      return NextResponse.json({ error: "Target reassignment category not found." }, { status: 404 });
    }

    const { error: reassignErr } = await access.admin.supabase
      .from("photos")
      .update({ category_id: reassignTo })
      .eq("category_id", id);

    if (reassignErr) {
      return NextResponse.json({ error: "Failed to reassign photos to the new category." }, { status: 503 });
    }
  }

  const { error: delErr, count: deletedCount } = await access.admin.supabase
    .from("categories")
    .delete({ count: "exact" })
    .eq("id", id);

  if (delErr) {
    return NextResponse.json({ error: "Category could not be deleted." }, { status: 503 });
  }
  if (!deletedCount) {
    return NextResponse.json({ error: "Category not found." }, { status: 404 });
  }

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "category_deleted",
    entity: "categories",
    entityId: id
  });

  return NextResponse.json({ ok: true });
}
