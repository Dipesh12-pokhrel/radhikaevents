import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/supabase/require-admin";
import { verifyCsrf } from "@/lib/security/csrf";
import { readJsonBodyWithLimit } from "@/lib/security/request";
import { logAdminAudit } from "@/lib/security/audit";
import {
  MAX_FILES_PER_REQUEST,
  processImageWithSharp,
  validateUploadedImageBuffer
} from "@/lib/security/image";
import {
  buildStoragePaths,
  GALLERY_BUCKET,
  removeStorageObjectsWithRetry,
  resolvePhotoUrlsBatch
} from "@/lib/supabase/storage";
import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BULK_DELETE = 25;

export async function GET(request: Request) {
  const access = await requireAdminAccess();
  if (!access.admin) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(48, Math.max(1, Number(url.searchParams.get("pageSize") ?? 12) || 12));
  const queryText = (url.searchParams.get("q") ?? "").trim();
  const categoryId = (url.searchParams.get("categoryId") ?? "").trim();
  const status = (url.searchParams.get("status") ?? "all").trim();

  let dbQuery = access.admin.supabase
    .from("photos")
    .select(
      "id, title, description, image_path, thumbnail_path, category_id, event_name, is_published, created_at, updated_at, categories(id, name, slug)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false });

  if (queryText) {
    dbQuery = dbQuery.ilike("title", `%${queryText}%`);
  }
  if (categoryId && UUID_RE.test(categoryId)) {
    dbQuery = dbQuery.eq("category_id", categoryId);
  }
  if (status === "published") {
    dbQuery = dbQuery.eq("is_published", true);
  } else if (status === "unpublished") {
    dbQuery = dbQuery.eq("is_published", false);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  dbQuery = dbQuery.range(from, to);

  const { data, count, error } = await dbQuery;
  if (error) {
    console.error("Failed to load photos:", error.message);
    return NextResponse.json({ error: "Photos could not be loaded." }, { status: 503 });
  }

  const rows = data ?? [];
  const pathsToSign: string[] = [];
  for (const row of rows) {
    if (row.image_path) pathsToSign.push(row.image_path);
    if (row.thumbnail_path) pathsToSign.push(row.thumbnail_path);
  }

  const signedMap = await resolvePhotoUrlsBatch(pathsToSign, 3600);
  const photos = rows.map((row) => ({
    ...row,
    image_url: signedMap.get(row.image_path) ?? null,
    thumbnail_url: (row.thumbnail_path ? signedMap.get(row.thumbnail_path) : null) ?? signedMap.get(row.image_path) ?? null
  }));

  return NextResponse.json({
    photos,
    total: count ?? 0,
    page,
    pageSize
  });
}

export async function POST(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  if (!getSupabaseServiceConfig()) {
    return NextResponse.json({ error: "Storage service key is not configured." }, { status: 503 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart upload payload." }, { status: 400 });
  }

  const files = formData.getAll("files").filter((entry): entry is File => entry instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "Select at least one image file to upload." }, { status: 400 });
  }
  if (files.length > MAX_FILES_PER_REQUEST) {
    return NextResponse.json(
      { error: `Maximum ${MAX_FILES_PER_REQUEST} files allowed per upload request.` },
      { status: 400 }
    );
  }

  const baseTitle = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const categoryId = String(formData.get("category_id") ?? "").trim();
  const eventName = String(formData.get("event_name") ?? "").trim();
  const isPublished = String(formData.get("is_published") ?? "false") === "true";

  if (!UUID_RE.test(categoryId)) {
    return NextResponse.json({ error: "A valid category is required." }, { status: 400 });
  }
  if (description.length > 2000) {
    return NextResponse.json({ error: "Description cannot exceed 2000 characters." }, { status: 400 });
  }
  if (eventName.length > 160) {
    return NextResponse.json({ error: "Event name cannot exceed 160 characters." }, { status: 400 });
  }

  const { data: catExists } = await access.admin.supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .maybeSingle();

  if (!catExists) {
    return NextResponse.json({ error: "Selected category does not exist." }, { status: 404 });
  }

  const serviceClient = createSupabaseServiceClient();
  const uploaded: unknown[] = [];

  for (let idx = 0; idx < files.length; idx++) {
    const file = files[idx];
    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const validation = validateUploadedImageBuffer(rawBuffer);
    if (!validation.ok) {
      return NextResponse.json({ error: `File ${idx + 1}: ${validation.error}` }, { status: 400 });
    }

    const processed = await processImageWithSharp(rawBuffer, validation.type);
    if (!processed.ok) {
      return NextResponse.json({ error: processed.error }, { status: 503 });
    }

    const { imagePath, thumbnailPath } = buildStoragePaths(processed.ext);

    const [mainUpload, thumbUpload] = await Promise.all([
      serviceClient.storage.from(GALLERY_BUCKET).upload(imagePath, processed.main, {
        contentType: processed.mime,
        upsert: false
      }),
      serviceClient.storage.from(GALLERY_BUCKET).upload(thumbnailPath, processed.thumbnail, {
        contentType: "image/webp",
        upsert: false
      })
    ]);

    if (mainUpload.error || thumbUpload.error) {
      await removeStorageObjectsWithRetry([imagePath, thumbnailPath]);
      console.error("Storage upload failed:", mainUpload.error?.message || thumbUpload.error?.message);
      return NextResponse.json({ error: "Failed to store uploaded image." }, { status: 503 });
    }

    const titleForPhoto =
      files.length === 1 && baseTitle
        ? baseTitle.slice(0, 160)
        : baseTitle
          ? `${baseTitle.slice(0, 150)} (${idx + 1})`
          : `Event Photo ${idx + 1}`;

    const { data: inserted, error: dbErr } = await access.admin.supabase
      .from("photos")
      .insert({
        title: titleForPhoto,
        description: description || null,
        image_path: imagePath,
        thumbnail_path: thumbnailPath,
        category_id: categoryId,
        event_name: eventName || null,
        is_published: isPublished,
        created_by: access.admin.user.id
      })
      .select("id, title, description, image_path, thumbnail_path, category_id, event_name, is_published, created_at")
      .single();

    if (dbErr || !inserted) {
      await removeStorageObjectsWithRetry([imagePath, thumbnailPath]);
      console.error("Photo DB insert failed:", dbErr?.message);
      return NextResponse.json({ error: "Failed to save photo record." }, { status: 503 });
    }

    await logAdminAudit({
      actorId: access.admin.user.id,
      action: "photo_uploaded",
      entity: "photos",
      entityId: inserted.id
    });

    uploaded.push(inserted);
  }

  return NextResponse.json({ photos: uploaded }, { status: 201 });
}

export async function PATCH(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error }, { status: access.status });

  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    if (!getSupabaseServiceConfig()) {
      return NextResponse.json({ error: "Storage service key is not configured." }, { status: 503 });
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "Invalid multipart payload." }, { status: 400 });
    }

    const id = String(formData.get("id") ?? "").trim();
    const file = formData.get("file");
    if (!UUID_RE.test(id) || !(file instanceof File)) {
      return NextResponse.json({ error: "A valid photo ID and replacement image are required." }, { status: 400 });
    }

    const { data: existing } = await access.admin.supabase
      .from("photos")
      .select("id, image_path, thumbnail_path")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const validation = validateUploadedImageBuffer(rawBuffer);
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });

    const processed = await processImageWithSharp(rawBuffer, validation.type);
    if (!processed.ok) return NextResponse.json({ error: processed.error }, { status: 503 });

    const { imagePath, thumbnailPath } = buildStoragePaths(processed.ext);
    const serviceClient = createSupabaseServiceClient();

    const [mainUpload, thumbUpload] = await Promise.all([
      serviceClient.storage.from(GALLERY_BUCKET).upload(imagePath, processed.main, {
        contentType: processed.mime,
        upsert: false
      }),
      serviceClient.storage.from(GALLERY_BUCKET).upload(thumbnailPath, processed.thumbnail, {
        contentType: "image/webp",
        upsert: false
      })
    ]);

    if (mainUpload.error || thumbUpload.error) {
      await removeStorageObjectsWithRetry([imagePath, thumbnailPath]);
      return NextResponse.json({ error: "Failed to store replacement image." }, { status: 503 });
    }

    const { data: updated, error: updateErr } = await access.admin.supabase
      .from("photos")
      .update({ image_path: imagePath, thumbnail_path: thumbnailPath })
      .eq("id", id)
      .select("id, title, image_path, thumbnail_path, is_published, updated_at")
      .single();

    if (updateErr || !updated) {
      await removeStorageObjectsWithRetry([imagePath, thumbnailPath]);
      return NextResponse.json({ error: "Failed to update photo record." }, { status: 503 });
    }

    await removeStorageObjectsWithRetry([existing.image_path, existing.thumbnail_path]);
    await logAdminAudit({
      actorId: access.admin.user.id,
      action: "photo_replaced",
      entity: "photos",
      entityId: id
    });

    return NextResponse.json({ photo: updated });
  }

  const parsed = await readJsonBodyWithLimit(request, 8192);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });

  const body = parsed.data as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "A valid photo ID is required." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (body.title !== undefined) {
    if (typeof body.title !== "string" || body.title.trim().length < 1 || body.title.trim().length > 160) {
      return NextResponse.json({ error: "Title must be between 1 and 160 characters." }, { status: 400 });
    }
    updates.title = body.title.trim();
  }
  if (body.description !== undefined) {
    if (body.description !== null && (typeof body.description !== "string" || body.description.trim().length > 2000)) {
      return NextResponse.json({ error: "Description cannot exceed 2000 characters." }, { status: 400 });
    }
    updates.description = typeof body.description === "string" ? body.description.trim() || null : null;
  }
  if (body.event_name !== undefined) {
    if (body.event_name !== null && (typeof body.event_name !== "string" || body.event_name.trim().length > 160)) {
      return NextResponse.json({ error: "Event name cannot exceed 160 characters." }, { status: 400 });
    }
    updates.event_name = typeof body.event_name === "string" ? body.event_name.trim() || null : null;
  }
  if (body.category_id !== undefined) {
    if (typeof body.category_id !== "string" || !UUID_RE.test(body.category_id)) {
      return NextResponse.json({ error: "A valid category ID is required." }, { status: 400 });
    }
    updates.category_id = body.category_id;
  }
  if (body.is_published !== undefined) {
    if (typeof body.is_published !== "boolean") {
      return NextResponse.json({ error: "Invalid publication status." }, { status: 400 });
    }
    updates.is_published = body.is_published;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update." }, { status: 400 });
  }

  const { data: updated, error } = await access.admin.supabase
    .from("photos")
    .update(updates)
    .eq("id", id)
    .select("id, title, description, image_path, thumbnail_path, category_id, event_name, is_published, updated_at")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Photo could not be updated." }, { status: 503 });
  }
  if (!updated) {
    return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  }

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: "photo_updated",
    entity: "photos",
    entityId: id
  });

  return NextResponse.json({ photo: updated });
}

export async function DELETE(request: Request) {
  const csrf = await verifyCsrf(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  const access = await requireAdminAccess();
  if (!access.admin) return NextResponse.json({ error: access.error, code: access.code }, { status: access.status });

  const url = new URL(request.url);
  const singleId = url.searchParams.get("id")?.trim();

  let ids: string[] = [];
  if (singleId) {
    if (!UUID_RE.test(singleId)) {
      return NextResponse.json({ error: "A valid photo ID is required." }, { status: 400 });
    }
    ids = [singleId];
  } else {
    const parsed = await readJsonBodyWithLimit(request, 8192);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    const rawIds = (parsed.data as { ids?: unknown } | null)?.ids;
    if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > MAX_BULK_DELETE) {
      return NextResponse.json(
        { error: `Provide between 1 and ${MAX_BULK_DELETE} photo IDs to delete.` },
        { status: 400 }
      );
    }
    if (!rawIds.every((val): val is string => typeof val === "string" && UUID_RE.test(val))) {
      return NextResponse.json({ error: "One or more photo IDs are invalid." }, { status: 400 });
    }
    ids = Array.from(new Set(rawIds));

    // Bulk delete is a sensitive action: require recent password re-entry (5-min window)
    if (ids.length > 1 && !access.admin.session.isRecentlyReauthenticated) {
      return NextResponse.json(
        { error: "Please re-enter your password to confirm bulk deletion.", code: "REAUTH_REQUIRED" },
        { status: 403 }
      );
    }
  }

  const { data: existingRows, error: fetchErr } = await access.admin.supabase
    .from("photos")
    .select("id, image_path, thumbnail_path")
    .in("id", ids);

  if (fetchErr) {
    return NextResponse.json({ error: "Unable to look up photos for deletion." }, { status: 503 });
  }
  if (!existingRows || existingRows.length === 0) {
    return NextResponse.json({ error: "No matching photos found." }, { status: 404 });
  }

  const { error: delErr } = await access.admin.supabase
    .from("photos")
    .delete()
    .in("id", existingRows.map((r) => r.id));

  if (delErr) {
    return NextResponse.json({ error: "Photos could not be deleted." }, { status: 503 });
  }

  const pathsToRemove = existingRows.flatMap((r) => [r.image_path, r.thumbnail_path]);
  await removeStorageObjectsWithRetry(pathsToRemove);

  await logAdminAudit({
    actorId: access.admin.user.id,
    action: existingRows.length > 1 ? "photo_bulk_deleted" : "photo_deleted",
    entity: "photos",
    entityId: existingRows.length === 1 ? existingRows[0].id : `${existingRows.length} items`
  });

  return NextResponse.json({ ok: true, deleted: existingRows.length });
}
