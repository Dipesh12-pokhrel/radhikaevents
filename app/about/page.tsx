import Image from "next/image";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

export default function AboutPage() {
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">OUR STORY</p><h1>Rooted in Butwal.<br /><em>Built around you.</em></h1></section><section className="about-layout section"><div><p className="eyebrow dark">WHO WE ARE</p><h2>A local team with<br /><em>a limitless vision.</em></h2><p>Radhika Events & Co. is a full-service event planning and management company based in Butwal, Nepal. We transform ideas into meaningful, beautifully executed experiences.</p><h3>Our mission</h3><p>To create seamless celebrations that feel personal, purposeful and unforgettable.</p><h3>Our vision</h3><p>To be Nepal&apos;s trusted name for thoughtful, world-class event experiences.</p></div><div className="about-image"><Image src="https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1100&q=85" alt="Radhika Events team" fill sizes="50vw" /></div></section></main><PublicFooter /></>;
}
