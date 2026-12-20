import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import GalleryGrid from "@/components/GalleryGrid";
import { getPublishedGalleryPhotos } from "@/lib/content";

export const revalidate = 900; // 15 minutes (signed URLs are valid for 60 minutes)

export default async function GalleryPage() {
  const items = await getPublishedGalleryPhotos();
  return (
    <>
      <PublicHeader />
      <main className="inner-page">
        <section className="inner-hero">
          <p className="eyebrow">SELECTED WORK</p>
          <h1>
            Moments worth <em>remembering.</em>
          </h1>
        </section>
        <section className="gallery-page section">
          <GalleryGrid items={items} />
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
