"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { Send } from "lucide-react";

const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

export default function ContactPage() {
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [whatsappFallback, setWhatsappFallback] = useState("");
  const [loadedAt, setLoadedAt] = useState<number>(0);

  useEffect(() => {
    setLoadedAt(Date.now());
  }, []);

  async function submitEnquiry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const formData = new FormData(event.currentTarget);
      const enquiryDetails = Array.from(formData.entries())
        .filter(([name]) => name !== "website" && name !== "requirements" && name !== "cf-turnstile-response")
        .map(([name, value]) => `${name.replaceAll("_", " ")}: ${value}`)
        .join("\n");
      const requirements = String(formData.get("requirements") ?? "").trim();
      const message = ["New event enquiry:", enquiryDetails, requirements ? `Requirements: ${requirements}` : ""]
        .filter(Boolean)
        .join("\n");
      setWhatsappFallback(`https://wa.me/9779847035072?text=${encodeURIComponent(message)}`);

      const payload: Record<string, unknown> = {
        ...Object.fromEntries(formData.entries()),
        _form_loaded_at: loadedAt
      };

      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error || "We couldn't send your enquiry. Please contact us directly.");
        return;
      }

      setWhatsappFallback("");
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We couldn't send your enquiry. Please contact us directly.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {turnstileSiteKey && (
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      )}
      <PublicHeader />
      <main className="inner-page">
        <section className="inner-hero">
          <p className="eyebrow">START A CONVERSATION</p>
          <h1>
            Let&apos;s plan <em>together.</em>
          </h1>
        </section>
        <section className="contact-layout section">
          <div>
            <p className="eyebrow dark">ENQUIRIES</p>
            <h2>
              Tell us about
              <br />
              <em>your occasion.</em>
            </h2>
            <p>Share a few details and our team will respond within one business day.</p>
          </div>
          {sent ? (
            <div className="success-card">
              <h3>Thank you.</h3>
              <p>Your enquiry has been received. Our team will be in touch soon.</p>
            </div>
          ) : (
            <form className="contact-form" onSubmit={submitEnquiry}>
              <div className="field-row">
                <label>
                  Full name
                  <input required name="full_name" maxLength={120} />
                </label>
                <label>
                  Email
                  <input required type="email" name="email" maxLength={254} />
                </label>
              </div>
              <div className="field-row">
                <label>
                  Phone
                  <input required name="phone" maxLength={40} />
                </label>
                <label>
                  Event type
                  <select name="event_type">
                    <option>Wedding</option>
                    <option>Corporate event</option>
                    <option>Concert</option>
                    <option>Private celebration</option>
                    <option>Other</option>
                  </select>
                </label>
              </div>
              <div className="field-row">
                <label>
                  Event date
                  <input type="date" name="event_date" />
                </label>
                <label>
                  Expected guests
                  <input type="number" name="expected_guests" min="1" max="1000000" />
                </label>
              </div>
              <label>
                Location
                <input name="location" maxLength={200} />
              </label>
              <label>
                Estimated budget (NPR)
                <input type="number" name="estimated_budget_npr" min="0" max="100000000000" />
              </label>
              <label>
                Event requirements
                <textarea name="requirements" rows={5} maxLength={5000} />
              </label>
              <label className="honeypot" aria-hidden="true">
                Leave this field empty
                <input name="website" tabIndex={-1} autoComplete="off" />
              </label>
              {turnstileSiteKey && <div className="cf-turnstile" data-sitekey={turnstileSiteKey} />}
              {error && (
                <p className="form-error" role="alert">
                  {error}{" "}
                  {whatsappFallback && (
                    <a href={whatsappFallback} target="_blank" rel="noopener noreferrer">
                      Send these details via WhatsApp
                    </a>
                  )}{" "}
                  <a href="mailto:radhika.events.co@gmail.com">Email us</a>.
                </p>
              )}
              <button className="button gold" type="submit" disabled={submitting}>
                {submitting ? "Sending..." : "Send Enquiry"} {!submitting && <Send size={16} />}
              </button>
            </form>
          )}
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
