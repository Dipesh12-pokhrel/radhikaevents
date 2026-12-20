import Link from "next/link";
import { Facebook, Instagram, Mail, MapPin, Phone } from "lucide-react";

export default function PublicFooter() {
  return (
    <footer className="footer">
      <div className="footer-main">
        <div><Link className="brand footer-brand" href="/"><span>RADHIKA</span><small>EVENTS &amp; CO.</small></Link><p>You Dream, We Plan!</p></div>
        <div><h4>Explore</h4><Link href="/about">About Us</Link><Link href="/services">Services</Link><Link href="/gallery">Gallery</Link><Link href="/events">Events</Link></div>
        <div><h4>Contact</h4><p><Phone size={14} /> 9847035072</p><p><Mail size={14} /> radhika.events.co@gmail.com</p><p><MapPin size={14} /> Butwal, Rupandehi, Nepal</p></div>
        <div><h4>Follow</h4><div className="socials"><a href="#" aria-label="Instagram"><Instagram size={18} /></a><a href="#" aria-label="Facebook"><Facebook size={18} /></a></div></div>
      </div>
      <div className="footer-bottom"><span>© 2026 Radhika Events &amp; Co.</span><span>Butwal · Nepal</span></div>
    </footer>
  );
}
