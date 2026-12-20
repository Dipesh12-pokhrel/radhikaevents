"use client";

import { useState } from "react";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { Send } from "lucide-react";

export default function ContactPage() {
  const [sent, setSent] = useState(false);
  return (
    <>
      <PublicHeader />
      <main className="inner-page">
        <section className="inner-hero"><p className="eyebrow">START A CONVERSATION</p><h1>Let&apos;s plan <em>together.</em></h1></section>
        <section className="contact-layout section">
          <div><p className="eyebrow dark">ENQUIRIES</p><h2>Tell us about<br /><em>your occasion.</em></h2><p>Share a few details and our team will respond within one business day.</p></div>
          {sent ? <div className="success-card"><h3>Thank you.</h3><p>Your enquiry has been received. We&apos;ll be in touch soon.</p></div> :
          <form className="contact-form" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
            <div className="field-row"><label>Full name<input required name="name" /></label><label>Email<input required type="email" name="email" /></label></div>
            <div className="field-row"><label>Phone<input required name="phone" /></label><label>Event type<select name="eventType"><option>Wedding</option><option>Corporate event</option><option>Concert</option><option>Private celebration</option><option>Other</option></select></label></div>
            <div className="field-row"><label>Event date<input type="date" name="date" /></label><label>Expected guests<input type="number" name="guests" /></label></div>
            <label>Location<input name="location" /></label><label>Estimated budget (NPR)<input type="number" name="budget" /></label>
            <label>Event requirements<textarea name="requirements" rows={5} /></label>
            <button className="button gold" type="submit">Send Enquiry <Send size={16} /></button>
          </form>}
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
