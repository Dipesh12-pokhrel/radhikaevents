import Image from "next/image";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { getPublishedContent } from "@/lib/content";

export default async function AboutPage() {
  const content = await getPublishedContent("about");
  const story = content?.find((item) => item.slug === "our-story");
  const additionalSections = content?.filter((item) => item.slug !== "our-story") ?? [];
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">OUR STORY</p><h1>{story?.title || <>Rooted in Butwal.<br /><em>Built around you.</em></>}</h1></section><section className="about-layout section"><div><p className="eyebrow dark">WHO WE ARE</p><h2>A local team with<br /><em>a limitless vision.</em></h2><p>{story?.summary || "Radhika Events & Co. is a full-service event planning and management company based in Butwal, Nepal. We transform ideas into meaningful, beautifully executed experiences."}</p>{story?.description && <p>{story.description}</p>}{!content && <><h3>Our mission</h3><p>To create seamless celebrations that feel personal, purposeful and unforgettable.</p><h3>Our vision</h3><p>To be Nepal&apos;s trusted name for thoughtful, world-class event experiences.</p></>}</div><div className="about-image">{story?.image_url && <Image src={story.image_url} alt="Radhika Events celebration" fill sizes="50vw" unoptimized />}</div></section>{!!additionalSections.length && <section className="process section"><div className="service-grid">{additionalSections.map((item) => <article className="about-content-card" key={item.id}><p className="eyebrow dark">{item.category || "OUR VALUES"}</p><h3>{item.title}</h3><p>{item.summary || item.description}</p></article>)}</div></section>}</main><PublicFooter /></>;
}
