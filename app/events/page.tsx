import Image from "next/image";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { getPublishedContent } from "@/lib/content";

export default async function EventsPage() {
  const events = await getPublishedContent("events") ?? [];
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">WHAT&apos;S NEXT</p><h1>Upcoming <em>experiences.</em></h1></section><section className="events-page section">
    {events.length ? <div className="public-event-grid">{events.map((event) => <article className="public-event-card" key={event.id}>
      <Link href={`/events/${event.slug}`} className="public-event-image">{event.image_url ? <Image src={event.image_url} alt={event.title} fill sizes="(max-width: 700px) 100vw, 50vw" unoptimized /> : <span>RADHIKA EVENTS</span>}</Link>
      <div className="public-event-info"><p className="eyebrow dark">{[event.category, event.event_date].filter(Boolean).join(" · ")}</p><h2><Link href={`/events/${event.slug}`}>{event.title}</Link></h2><p>{event.summary || ""}</p><small>{[event.venue, event.event_time].filter(Boolean).join(" · ")}</small><Link className="text-link dark-link" href="/contact">Enquire about this event →</Link></div>
    </article>)}</div> :
      <div className="empty-public-content"><h2>New events are coming soon.</h2><p>Have an event in mind? We&apos;d love to hear what you&apos;re planning.</p><Link className="button navy" href="/contact">Enquire with us</Link></div>}
  </section></main><PublicFooter /></>;
}
