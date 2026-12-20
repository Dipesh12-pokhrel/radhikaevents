import Image from "next/image";
import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { getPublishedContent } from "@/lib/content";

const previewServices = [
  ["Corporate Events", "Purposeful gatherings that strengthen brands and bring people together.", "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=85"],
  ["Concerts & Live Music", "Immersive productions, expertly managed from stage to audience.", "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=85"],
  ["Weddings & Celebrations", "Personal celebrations shaped with warmth, beauty and intention.", "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=85"],
  ["Grand Openings & Inaugurations", "Memorable launches that place every brand in the spotlight.", "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=85"],
  ["Event Production & Decoration", "Creative direction, decor, staging and technical production.", "https://images.unsplash.com/photo-1507504031003-b417219a0fde?auto=format&fit=crop&w=1200&q=85"]
];

export default async function ServicesPage() {
  const content = await getPublishedContent("services");
  const services = content ?? previewServices.map(([title, summary, image_url], index) => ({ id: title, title, summary, image_url, index }));

  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">WHAT WE CREATE</p><h1>Services with <em>purpose.</em></h1></section><section className="service-page section">
    {services.length ? services.map((service, index) => <article className="service-row" key={service.id}><div className="service-row-image">{service.image_url && <Image src={service.image_url} alt={service.title} fill sizes="50vw" unoptimized />}</div><div><span>{String(index + 1).padStart(2, "0")}</span><h2>{service.title}</h2><p>{service.summary || ""}</p><Link className="text-link dark-link" href="/contact">Plan this experience →</Link></div></article>) :
      <div className="empty-public-content"><h2>Our services are being updated.</h2><p>Tell us what you&apos;re planning and we&apos;ll help you shape it.</p><Link className="button navy" href="/contact">Enquire with us</Link></div>}
  </section></main><PublicFooter /></>;
}
