import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { getPublishedContent } from "@/lib/content";

export default async function EventDetailsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const events = await getPublishedContent("events") ?? [];
  const event = events.find((item) => item.slug === slug);
  if (!event) notFound();

  return <><PublicHeader /><main className="inner-page event-detail-page">
    <section className="event-detail-hero">
      {event.image_url && <Image src={event.image_url} alt={event.title} fill priority sizes="100vw" unoptimized />}
      <div className="hero-overlay" />
      <div className="event-detail-hero-content"><p className="eyebrow">{event.category || "RADHIKA EVENTS & CO."}</p><h1>{event.title}</h1><p>{event.summary}</p></div>
    </section>
    <section className="event-detail-layout section"><article><p className="eyebrow dark">ABOUT THIS EVENT</p><h2>{event.title}</h2><p>{event.description || event.summary || "Contact our team for more information about this event."}</p></article><aside className="event-info-card">
      <p><b>Date</b><span>{event.event_date || "To be announced"}</span></p>
      <p><b>Time</b><span>{event.event_time || "To be announced"}</span></p>
      <p><b>Venue</b><span>{event.venue || "To be announced"}</span></p>
      <Link className="button gold full" href="/contact">Enquire about this event</Link>
    </aside></section>
  </main><PublicFooter /></>;
}
