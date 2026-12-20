export type EnquiryEmailPayload = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  event_type: string;
  event_date: string | null;
  expected_guests: number | null;
  location: string | null;
  estimated_budget_npr: number | null;
  requirements: string | null;
  idempotency_key: string;
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeEmailHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function isResendConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() &&
      process.env.RESEND_FROM_EMAIL?.trim() &&
      process.env.ADMIN_NOTIFICATION_EMAIL?.trim()
  );
}

export async function sendEnquiryNotificationEmail(
  enquiry: EnquiryEmailPayload,
  maxAttempts = 3
): Promise<{ ok: boolean; attempts: number; error: string | null }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  const toEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();

  if (!apiKey || !fromEmail || !toEmail) {
    return {
      ok: false,
      attempts: 0,
      error: "Email service is not configured (missing RESEND_API_KEY, RESEND_FROM_EMAIL, or ADMIN_NOTIFICATION_EMAIL)."
    };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
  const adminLink = `${siteUrl}/admin/dashboard/enquiries`;

  const safeSubject = sanitizeEmailHeader(`New Event Enquiry: ${enquiry.event_type} — ${enquiry.full_name}`).slice(0, 180);
  const safeReplyTo = sanitizeEmailHeader(enquiry.email);

  const rows: [string, string][] = [
    ["Name", enquiry.full_name],
    ["Email", enquiry.email],
    ["Phone", enquiry.phone],
    ["Event Type", enquiry.event_type],
    ["Event Date", enquiry.event_date || "Flexible / Not specified"],
    ["Expected Guests", enquiry.expected_guests ? enquiry.expected_guests.toLocaleString() : "Not specified"],
    ["Location", enquiry.location || "Not specified"],
    [
      "Estimated Budget",
      enquiry.estimated_budget_npr !== null ? `NPR ${enquiry.estimated_budget_npr.toLocaleString()}` : "Not specified"
    ],
    ["Requirements", enquiry.requirements || "None provided"]
  ];

  const html = `
    <div style="font-family: Arial, sans-serif; color: #202020; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #0b1935; margin-bottom: 16px;">New Event Enquiry</h2>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
        ${rows
          .map(
            ([label, val]) => `
          <tr>
            <td style="padding: 8px 10px; border: 1px solid #e5e7eb; font-weight: 600; width: 160px; background: #f7f3e9;">${escapeHtml(label)}</td>
            <td style="padding: 8px 10px; border: 1px solid #e5e7eb; white-space: pre-wrap;">${escapeHtml(val)}</td>
          </tr>`
          )
          .join("")}
      </table>
      <p>
        <a href="${escapeHtml(adminLink)}" style="display: inline-block; padding: 10px 18px; background: #0b1935; color: #ffffff; text-decoration: none;">
          Open Admin Dashboard
        </a>
      </p>
      <p style="font-size: 12px; color: #666;">Login required to view and manage enquiries.</p>
    </div>
  `.trim();

  let lastError: string | null = null;
  let attempts = 0;

  for (let i = 1; i <= maxAttempts; i++) {
    attempts = i;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(3000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": enquiry.idempotency_key
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          reply_to: safeReplyTo,
          subject: safeSubject,
          html
        })
      });

      if (response.ok) {
        return { ok: true, attempts, error: null };
      }

      const errText = await response.text();
      lastError = `Resend HTTP ${response.status}: ${errText.slice(0, 300)}`;
      // Do not retry 4xx client errors (except 429)
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message.slice(0, 300) : "Network error sending email";
    }

    if (i < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 300 * Math.pow(2, i - 1)));
    }
  }

  return { ok: false, attempts, error: lastError };
}
