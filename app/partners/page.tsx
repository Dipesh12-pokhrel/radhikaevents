import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

const partners = ["LOOM", "NOVA", "HIMALAYA", "MERIDIAN", "CROWN", "ATLAS"];
export default function PartnersPage() {
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">OUR NETWORK</p><h1>Our Partners <em>&amp; Clients</em></h1><p>Building meaningful partnerships. Creating extraordinary experiences together.</p></section><section className="partners-page section"><p className="eyebrow dark">OFFICIAL PARTNERS</p><div className="partner-grid">{partners.map((p) => <div className="partner-logo" key={p}>{p}<small>PARTNER</small></div>)}</div></section></main><PublicFooter /></>;
}
