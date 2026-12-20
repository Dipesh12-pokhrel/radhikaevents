import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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

export async function getPublishedContent(section: ContentSection): Promise<ContentItem[] | null> {
  if (!getSupabaseConfig()) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("content_items")
    .select("id, section, title, slug, summary, description, image_url, category, event_date, event_time, venue, published, sort_order, created_at, updated_at")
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
