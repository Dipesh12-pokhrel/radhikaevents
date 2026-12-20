import { notFound } from "next/navigation";
import ContentManager from "@/components/ContentManager";
import type { ContentSection } from "@/lib/content";

const contentSections = ["homepage", "about", "services", "gallery", "events", "partners", "testimonials"] as const;
type ManagedSection = typeof contentSections[number];

function isManagedSection(section: string): section is ManagedSection {
  return contentSections.some((candidate) => candidate === section);
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isManagedSection(section)) notFound();
  return <ContentManager section={section} />;
}
