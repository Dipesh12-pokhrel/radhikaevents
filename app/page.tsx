import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, Gem, Heart, Sparkles, Users } from "lucide-react";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

const services = [
  { title: "Weddings & Celebrations", image: "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=900&q=85", text: "Thoughtful celebrations shaped around your story." },
  { title: "Corporate Events", image: "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=900&q=85", text: "Elegant experiences for brands and teams." },
  { title: "Concerts & Live Music", image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=900&q=85", text: "Immersive productions that move every audience." }
];

export default function HomePage() {
  return (
    <>
      <PublicHeader />
      <main>
        <section className="hero">
          <Image src="https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1800&q=90" alt="Elegant evening event" fill priority sizes="100vw" />
          <div className="hero-overlay" />
          <div className="hero-content">
            <p className="eyebrow">EVENT PLANNING & MANAGEMENT</p>
            <h1>Creating Moments.<br /><em>Crafting Memories.</em></h1>
            <p className="hero-copy">From grand celebrations to intimate gatherings, we bring your vision to life with creativity, precision, and excellence.</p>
            <div className="hero-actions">
              <Link className="button gold" href="/contact">Plan Your Event <ArrowRight size={17} /></Link>
              <Link className="button outline" href="/services">Explore Our Services</Link>
            </div>
          </div>
          <div className="hero-number">EST. <strong>2018</strong></div>
        </section>

        <section className="intro section">
          <div className="intro-visual">
            <Image src="https://images.unsplash.com/photo-1507504031003-b417219a0fde?auto=format&fit=crop&w=1000&q=85" alt="Wedding celebration" fill sizes="45vw" />
            <span className="image-caption">Butwal / Nepal</span>
          </div>
          <div className="intro-copy">
            <p className="eyebrow dark">OUR STORY</p>
            <h2>Rooted in Butwal.<br /><em>Built around you.</em></h2>
            <p>Radhika Events & Co. creates considered, memorable experiences across Nepal. Every detail is designed with purpose, from the first conversation to the final moment.</p>
            <Link className="text-link" href="/about">Discover our story <ArrowRight size={16} /></Link>
            <div className="signature">Radhika Events <span>&amp; Co.</span></div>
          </div>
        </section>

        <section className="services-section section">
          <div className="section-heading">
            <div><p className="eyebrow">WHAT WE CREATE</p><h2>Our signature <em>services</em></h2></div>
            <Link className="text-link light" href="/services">View all services <ArrowRight size={16} /></Link>
          </div>
          <div className="service-grid">
            {services.map((service, i) => (
              <article className="service-card" key={service.title}>
                <div className="card-image"><Image src={service.image} alt={service.title} fill sizes="33vw" /><span>0{i + 1}</span></div>
                <h3>{service.title}</h3>
                <p>{service.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="why section">
          <div className="why-copy">
            <p className="eyebrow dark">THE RADHIKA DIFFERENCE</p>
            <h2>Details that define<br /><em>the extraordinary.</em></h2>
            <div className="feature-list">
              {[
                { label: "One team, every occasion", Icon: Users },
                { label: "Details without compromise", Icon: Gem },
                { label: "Rooted in the community", Icon: Heart },
                { label: "Your vision, our craft", Icon: Sparkles }
              ].map(({ label, Icon }) => (
                <div className="feature" key={label}><span><Icon size={20} /></span><p>{label}</p></div>
              ))}
            </div>
          </div>
          <div className="why-image"><Image src="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=85" alt="Live event" fill sizes="50vw" /></div>
        </section>

        <section className="process section">
          <div className="section-heading centered"><p className="eyebrow dark">HOW IT WORKS</p><h2>From idea to <em>unforgettable</em></h2></div>
          <div className="process-grid">
            {[["01", "Consultation", "We listen to your story, priorities and aspirations."], ["02", "Planning", "Every element is considered, aligned and beautifully planned."], ["03", "Execution", "Our team brings the experience to life with precision."], ["04", "Coordination", "We remain present so you can enjoy every moment."]].map(([num, title, text]) => (
              <div className="process-step" key={num}><span>{num}</span><h3>{title}</h3><p>{text}</p></div>
            ))}
          </div>
        </section>

        <section className="event-cta">
          <Image src="https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1800&q=85" alt="Upcoming event" fill sizes="100vw" />
          <div className="event-cta-overlay" />
          <div className="event-cta-content">
            <p className="eyebrow">UPCOMING PROGRAMME</p>
            <h2>An evening of music<br /><em>under the stars</em></h2>
            <div className="event-meta"><span><CalendarDays size={17} /> 24 JAN 2027</span><span>Butwal, Nepal</span></div>
            <Link className="button gold" href="/events">Explore Events <ArrowRight size={17} /></Link>
          </div>
        </section>

        <section className="contact-banner">
          <p>LET&apos;S CREATE SOMETHING</p><h2>Extraordinary together.</h2>
          <Link className="circle-link" href="/contact" aria-label="Contact us"><ArrowRight /></Link>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
