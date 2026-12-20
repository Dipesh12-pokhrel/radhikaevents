import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

export default function AccountPage() {
  return <><PublicHeader /><main className="inner-page"><section className="inner-hero"><p className="eyebrow">CUSTOMER BOOKINGS</p><h1>How can we <em>help?</em></h1></section><section className="empty-public-content section"><h2>Booking history is not available online yet.</h2><p>For help with an event enquiry or booking, contact our team directly.</p><Link className="button navy" href="/contact">Contact us</Link></section></main><PublicFooter /></>;
}
