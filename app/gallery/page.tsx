import Image from "next/image";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

const photos = [
  ["Weddings","photo-1519225421980-715cb0215aed"],
  ["Corporate","photo-1505373877841-8d25f7d46678"],
  ["Concerts","photo-1501386761578-eac5c94b800a"],
  ["College Festivals","photo-1523580494863-6f3031224c94"],
  ["Grand Openings","photo-1492684223066-81342ee5ff30"],
  ["Production","photo-1507504031003-b417219a0fde"],
  ["Celebrations","photo-1464366400600-7168b8af9bc3"],
  ["Live Music","photo-1514525253161-7a46d19cd819"],
  ["Decor","photo-1519167758481-83f550bb49b3"]
];
export default function GalleryPage() {
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">SELECTED WORK</p><h1>Moments worth <em>remembering.</em></h1></section><section className="gallery-page section"><div className="gallery-tabs"><button className="active">All Events</button><button>Weddings</button><button>Corporate</button><button>Concerts</button><button>College Festivals</button></div><div className="gallery-grid">{photos.map(([label,id]) => <article key={id}><Image src={`https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=85`} alt={label} fill sizes="33vw" /><span>{label}</span></article>)}</div></section></main><PublicFooter /></>;
}
