import Image from "next/image";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

export default function EventsPage() {
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">WHAT&apos;S NEXT</p><h1>Upcoming <em>experiences.</em></h1></section><section className="events-page section"><article className="event-feature"><div><Image src="https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1200&q=85" alt="An evening under the stars" fill sizes="60vw" /></div><div className="event-details"><p className="eyebrow dark">LIVE MUSIC · 24 JAN 2027</p><h2>An Evening Under<br /><em>the Stars</em></h2><p>Butwal View Point · 6:30 PM</p><Link className="button navy" href="/events/an-evening-under-the-stars/tickets">Get Tickets</Link></div></article></section></main><PublicFooter /></>;
}
