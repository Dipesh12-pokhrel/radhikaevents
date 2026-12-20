import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import GalleryGrid from "@/components/GalleryGrid";
import { getPublishedContent } from "@/lib/content";

export default async function GalleryPage() {
  const items = await getPublishedContent("gallery") ?? [];
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">SELECTED WORK</p><h1>Moments worth <em>remembering.</em></h1></section><section className="gallery-page section"><GalleryGrid items={items} /></section></main><PublicFooter /></>;
}
