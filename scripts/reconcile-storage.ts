/**
 * Reconcile Supabase Storage (event-gallery) against public.photos.
 * Dry-run by default; pass --delete-orphans to remove orphaned storage files.
 *
 * Usage:
 *   node --experimental-strip-types scripts/reconcile-storage.ts
 *   node --experimental-strip-types scripts/reconcile-storage.ts --delete-orphans
 */
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const BUCKET = "event-gallery";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function listAllObjects(supabase: SupabaseClient<any, any, any>, prefix = ""): Promise<string[]> {
  const paths: string[] = [];
  const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit: 1000 });
  if (error) throw new Error(`Storage list failed at "${prefix}": ${error.message}`);

  for (const item of data ?? []) {
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      const nested = await listAllObjects(supabase, fullPath);
      paths.push(...nested);
    } else {
      paths.push(fullPath);
    }
  }
  return paths;
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const deleteOrphans = process.argv.includes("--delete-orphans");

  if (!url || !serviceKey) {
    console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: photos, error: dbErr } = await supabase
    .from("photos")
    .select("id, image_path, thumbnail_path");
  if (dbErr) throw new Error(`DB query failed: ${dbErr.message}`);

  const referenced = new Set<string>();
  const dbStoragePaths: { id: string; path: string }[] = [];

  for (const p of photos ?? []) {
    if (p.image_path && !/^https?:\/\//i.test(p.image_path)) {
      referenced.add(p.image_path);
      dbStoragePaths.push({ id: p.id, path: p.image_path });
    }
    if (p.thumbnail_path && !/^https?:\/\//i.test(p.thumbnail_path)) {
      referenced.add(p.thumbnail_path);
      dbStoragePaths.push({ id: p.id, path: p.thumbnail_path });
    }
  }

  const storageFiles = await listAllObjects(supabase, "gallery");
  const storageSet = new Set(storageFiles);

  const orphanedFiles = storageFiles.filter((file) => !referenced.has(file));
  const brokenRecords = dbStoragePaths.filter((rec) => !storageSet.has(rec.path));

  console.log(`Storage objects: ${storageFiles.length}`);
  console.log(`Referenced paths: ${referenced.size}`);
  console.log(`Orphaned files: ${orphanedFiles.length}`);
  for (const f of orphanedFiles) console.log(`  ORPHAN: ${f}`);
  console.log(`Broken DB records: ${brokenRecords.length}`);
  for (const r of brokenRecords) console.log(`  BROKEN: photo=${r.id} missing=${r.path}`);

  if (deleteOrphans && orphanedFiles.length > 0) {
    const { error: rmErr } = await supabase.storage.from(BUCKET).remove(orphanedFiles);
    if (rmErr) throw new Error(`Failed removing orphans: ${rmErr.message}`);
    console.log(`Deleted ${orphanedFiles.length} orphaned file(s).`);
  }
}

main().catch((err) => {
  console.error("Reconciliation error:", err);
  process.exit(1);
});
