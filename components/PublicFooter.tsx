import Link from "next/link";
import Image from "next/image";
import { Facebook, Instagram, Mail, MapPin, Music2, Phone } from "lucide-react";
import ContactWidget from "./ContactWidget";

export default function PublicFooter() {
  return (
    <>
      <footer className="footer">
        <div className="footer-main">
          <div><Link className="brand footer-brand" href="/"><Image src="/radhika-logo.png" alt="Radhika Events & Co." width={110} height={125} /><span>You Dream, We Plan!</span></Link></div>
          <div><h4>Explore</h4><Link href="/about">About Us</Link><Link href="/services">Services</Link><Link href="/gallery">Gallery</Link><Link href="/events">Events</Link></div>
          <div><h4>Contact</h4><p><Phone size={14} /><a href="tel:+9779847035072">9847035072</a></p><p><Mail size={14} /><a href="mailto:radhika.events.co@gmail.com">radhika.events.co@gmail.com</a></p><p><MapPin size={14} /> Butwal, Rupandehi, Nepal</p></div>
          <div><h4>Follow</h4><div className="socials">
            <a href="https://www.facebook.com/profile.php?id=61595041858502" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><Facebook size={18} /></a>
            <a href="https://www.instagram.com/radhika.events.co/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><Instagram size={18} /></a>
            <a href="https://www.tiktok.com/@radhika.events.co" target="_blank" rel="noopener noreferrer" aria-label="TikTok"><Music2 size={18} /></a>
          </div></div>
        </div>
        <div className="footer-bottom"><span>© 2026 Radhika Events &amp; Co.</span><span>Butwal · Nepal</span></div>
      </footer>
      <ContactWidget />
    </>
  );
}
