"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { PublicGalleryPhoto } from "@/lib/content";

export default function GalleryGrid({ items }: { items: PublicGalleryPhoto[] }) {
  const categories = ["All Events", ...new Set(items.map((item) => item.category_name).filter(Boolean))];
  const [category, setCategory] = useState("All Events");
  const [selected, setSelected] = useState<PublicGalleryPhoto | null>(null);
  const visible = category === "All Events" ? items : items.filter((item) => item.category_name === category);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!items.length) {
    return (
      <div className="empty-public-content">
        <h2>Our gallery is growing.</h2>
        <p>We&apos;ll share event moments here as new galleries are published.</p>
      </div>
    );
  }

  return (
    <>
      <div className="gallery-tabs" role="group" aria-label="Filter gallery">
        {categories.map((option) => (
          <button
            className={category === option ? "active" : ""}
            type="button"
            key={option}
            onClick={() => setCategory(option)}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="gallery-grid">
        {visible.map((item) => (
          <button
            className="gallery-item"
            type="button"
            key={item.id}
            onClick={() => setSelected(item)}
            aria-label={`View ${item.title}`}
          >
            {item.thumbnail_url ? (
              <Image
                src={item.thumbnail_url}
                alt={item.title}
                fill
                sizes="(max-width: 700px) 100vw, 33vw"
                unoptimized
              />
            ) : (
              <span className="gallery-placeholder">RADHIKA EVENTS</span>
            )}
            <span>{item.title}</span>
          </button>
        ))}
      </div>
      {selected && (
        <div
          className="gallery-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={selected.title}
          onClick={() => setSelected(null)}
        >
          <button type="button" className="lightbox-close" onClick={() => setSelected(null)} aria-label="Close image">
            <X />
          </button>
          {selected.image_url && (
            <Image
              src={selected.image_url}
              alt={selected.title}
              width={1400}
              height={1000}
              unoptimized
              onClick={(event) => event.stopPropagation()}
            />
          )}
          <div className="lightbox-caption">
            <b>{selected.title}</b>
            <span>{selected.description || selected.event_name || ""}</span>
          </div>
        </div>
      )}
    </>
  );
}
