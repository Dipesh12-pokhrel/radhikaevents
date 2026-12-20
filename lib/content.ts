import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolvePhotoUrlsBatch } from "@/lib/supabase/storage";

export type ContentSection = "homepage" | "about" | "services" | "gallery" | "events" | "partners" | "testimonials";

export type ContentItem = {
  id: string;
  section: ContentSection;
  title: string;
  slug: string;
  summary: string | null;
  description: string | null;
  image_url: string | null;
  category: string | null;
  event_date: string | null;
  event_time: string | null;
  venue: string | null;
  published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type PublicGalleryPhoto = {
  id: string;
  title: string;
  description: string | null;
  event_name: string | null;
  category_name: string;
  image_url: string | null;
  thumbnail_url: string | null;
};

export async function getPublishedContent(section: ContentSection): Promise<ContentItem[] | null> {
  if (!getSupabaseConfig()) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("content_items")
    .select(
      "id, section, title, slug, summary, description, image_url, category, event_date, event_time, venue, published, sort_order, created_at, updated_at"
    )
    .eq("section", section)
    .eq("published", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    console.error(`Could not load published ${section} content:`, error.message);
    throw new Error(`Published ${section} content could not be loaded.`);
  }
  return data as ContentItem[];
}

export async function getPublishedGalleryPhotos(): Promise<PublicGalleryPhoto[]> {
  if (!getSupabaseConfig()) return [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("photos")
    .select("id, title, description, image_path, thumbnail_path, event_name, categories(name)")
    .eq("is_published", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load published gallery photos:", error.message);
    return [];
  }

  const rows = data ?? [];
  const paths: string[] = [];
  for (const r of rows) {
    if (r.image_path) paths.push(r.image_path);
    if (r.thumbnail_path) paths.push(r.thumbnail_path);
  }

  // Signed URLs valid for 1 hour; page revalidates every 15 minutes so URLs never expire mid-view.
  const signedMap = await resolvePhotoUrlsBatch(paths, 3600);

  return rows.map((row) => {
    const catObj = row.categories as unknown as { name?: string } | null;
    const imageUrl = signedMap.get(row.image_path) ?? null;
    const thumbUrl = (row.thumbnail_path ? signedMap.get(row.thumbnail_path) : null) ?? imageUrl;
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      event_name: row.event_name,
      category_name: catObj?.name || "Events",
      image_url: imageUrl,
      thumbnail_url: thumbUrl
    };
  });
}
