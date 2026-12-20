import Image from "next/image";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { getPublishedContent } from "@/lib/content";

export default async function PartnersPage() {
  const partners = await getPublishedContent("partners") ?? [];
  const categories = [...new Set(partners.map((partner) => partner.category || "Partners"))];
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">OUR NETWORK</p><h1>Our Partners <em>&amp; Clients</em></h1><p>Building meaningful partnerships. Creating extraordinary experiences together.</p></section><section className="partners-page section">
    {partners.length ? categories.map((category) => <div className="partner-category" key={category}><p className="eyebrow dark">{category}</p><div className="partner-grid">{partners.filter((partner) => (partner.category || "Partners") === category).map((partner) => <article className="partner-card" key={partner.id}>
      {partner.image_url && <Image src={partner.image_url} alt={`${partner.title} logo`} width={160} height={100} unoptimized />}
      <h2>{partner.title}</h2>
      {partner.summary && <p>{partner.summary}</p>}
    </article>)}</div></div>) :
      <div className="empty-public-content"><h2>Our community makes every event stronger.</h2><p>Partner and client features will appear here as they are confirmed.</p></div>}
  </section></main><PublicFooter /></>;
}
