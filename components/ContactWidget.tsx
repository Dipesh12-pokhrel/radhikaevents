"use client";

import Link from "next/link";
import { Mail, MessageCircle, Phone, X } from "lucide-react";
import { useState } from "react";

const whatsappUrl = "https://wa.me/9779847035072?text=Hello%20Radhika%20Events%2C%20I%27d%20like%20to%20ask%20about%20planning%20an%20event.";

export default function ContactWidget() {
  const [open, setOpen] = useState(false);

  return (
    <div className="contact-widget">
      {open && (
        <div className="contact-popover">
          <div className="contact-popover-head">
            <div><strong>Let&apos;s plan together.</strong><small>Choose how you&apos;d like to reach us.</small></div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close contact options"><X size={17} /></button>
          </div>
          <a className="contact-option whatsapp-option" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={18} /><span><b>WhatsApp us</b><small>Chat directly with our team</small></span>
          </a>
          <a className="contact-option" href="tel:+9779847035072"><Phone size={18} /><span><b>Call 9847035072</b><small>Speak with our team</small></span></a>
          <Link className="contact-option" href="/contact" onClick={() => setOpen(false)}><Mail size={18} /><span><b>Send an enquiry</b><small>Tell us about your event</small></span></Link>
        </div>
      )}
      <button className="contact-widget-button" type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <X size={19} /> : <MessageCircle size={19} />}
        <span>{open ? "Close" : "Contact us"}</span>
      </button>
    </div>
  );
}
