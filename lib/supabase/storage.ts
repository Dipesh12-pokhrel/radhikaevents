import crypto from "node:crypto";
import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";

export const GALLERY_BUCKET = "event-gallery";

export function getSignedUrlTtlSeconds(): number {
  const raw = Number(process.env.GALLERY_SIGNED_URL_TTL_SECONDS ?? 3600);
  if (!Number.isFinite(raw)) return 3600;
  return Math.min(86400, Math.max(60, Math.floor(raw)));
}

export const SIGNED_URL_TTL_SECONDS = getSignedUrlTtlSeconds();

export function buildStoragePaths(ext: string, now = new Date()): { imagePath: string; thumbnailPath: string } {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const id = crypto.randomUUID();
  return {
    imagePath: `gallery/${year}/${month}/${id}.${ext}`,
    thumbnailPath: `gallery/${year}/${month}/thumb_${id}.webp`
  };
}

export function isExternalHttpUrl(path: string): boolean {
  return /^https?:\/\//i.test(path);
}

/**
 * Resolve a storage path (or legacy external URL) into a displayable URL.
 * Private bucket paths are converted to short-lived signed URLs via service-role.
 */
export async function resolvePhotoUrl(pathOrUrl: string | null, ttlSeconds = SIGNED_URL_TTL_SECONDS): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (isExternalHttpUrl(pathOrUrl)) return pathOrUrl;
  if (!getSupabaseServiceConfig()) return null;

  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.storage
    .from(GALLERY_BUCKET)
    .createSignedUrl(pathOrUrl, ttlSeconds);

  if (error || !data?.signedUrl) {
    console.error("Failed to sign storage URL:", error?.message);
    return null;
  }
  return data.signedUrl;
}

/**
 * Batch-resolve storage paths into signed URLs in a single Supabase Storage API call.
 */
export async function resolvePhotoUrlsBatch(
  paths: string[],
  ttlSeconds = SIGNED_URL_TTL_SECONDS
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const storagePaths: string[] = [];

  for (const p of paths) {
    if (!p) continue;
    if (isExternalHttpUrl(p)) {
      result.set(p, p);
    } else {
      storagePaths.push(p);
    }
  }

  if (storagePaths.length === 0 || !getSupabaseServiceConfig()) {
    return result;
  }

  const uniquePaths = Array.from(new Set(storagePaths));
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.storage
    .from(GALLERY_BUCKET)
    .createSignedUrls(uniquePaths, ttlSeconds);

  if (error || !data) {
    console.error("Failed to batch sign storage URLs:", error?.message);
    return result;
  }

  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      result.set(entry.path, entry.signedUrl);
    }
  }
  return result;
}

export async function removeStorageObjectsWithRetry(paths: (string | null | undefined)[], maxAttempts = 3): Promise<void> {
  const storagePaths = paths.filter((p): p is string => Boolean(p) && !isExternalHttpUrl(p as string));
  if (storagePaths.length === 0 || !getSupabaseServiceConfig()) return;

  const supabase = createSupabaseServiceClient();
  let lastError: string | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const { error } = await supabase.storage.from(GALLERY_BUCKET).remove(storagePaths);
    if (!error) return;
    lastError = error.message;
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }

  console.error(`Storage deletion failed after ${maxAttempts} attempts:`, lastError);
}
