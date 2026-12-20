# Admin Dashboard Setup, Security & Operations Guide

## 1. Environment Variables

Copy `.env.example` to `.env.local` for local/test development, and set these in your hosting provider (e.g., Vercel) for production:

| Variable | Side | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client & Server | Supabase anon/publishable key (safe for browser; RLS enforced) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Admin provisioning, persistent rate limits, private storage signed URLs, and validated enquiry inserts. **Never prefix with `NEXT_PUBLIC_`.** |
| `NEXT_PUBLIC_SITE_URL` | Client & Server | Canonical site origin (e.g., `https://radhikaevent.com`) used for CSRF origin checks and admin email links |
| `GALLERY_SIGNED_URL_TTL_SECONDS` | **Server only** | Signed URL lifetime in seconds for `event-gallery` (default `3600`, clamped `60–86400`). Note: if a photo is unpublished, previously issued signed URLs remain valid until `GALLERY_SIGNED_URL_TTL_SECONDS` plus the `/gallery` ISR cache window (`900s`) expire. |
| `RESEND_API_KEY` | **Server only** | Resend API key for enquiry notification emails |
| `RESEND_FROM_EMAIL` | **Server only** | Verified sender address (e.g., `Radhika Events <noreply@radhikaevent.com>`) |
| `ADMIN_NOTIFICATION_EMAIL` | **Server only** | Recipient email address for new enquiry alerts |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Client | Optional Cloudflare Turnstile site key (leave empty to keep disabled) |
| `TURNSTILE_SECRET_KEY` | **Server only** | Optional Cloudflare Turnstile secret key |

---

## 2. How to Add Values & Apply Migrations in Supabase

1. **Get your Supabase keys:**
   - Open your Supabase Project Dashboard → **Settings → API**.
   - Copy **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`.
   - Copy **anon / publishable** key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Copy **service_role** secret key → `SUPABASE_SERVICE_ROLE_KEY` (keep server-only!).
2. **Apply Database Schema & Migrations (TEST project first):**
   - Open **SQL Editor** in Supabase.
   - If starting on a fresh project, run `supabase/schema.sql` first.
   - Run `supabase/migrations/0001_revoke_anon_enquiries_insert.sql`.
   - Run `supabase/migrations/0002_admin_dashboard_schema_and_rls.sql`.
3. **Disable Public Signups & Configure Auth URLs:**
   - Go to **Authentication → Providers → Email** and **disable "Allow new users to sign up"** (or under **Authentication → Sign In / Up**, turn off public signups).
   - Go to **Authentication → URL Configuration**:
     - Set **Site URL** to `http://localhost:3000` (test) or `https://radhikaevent.com` (prod).
     - Add `http://localhost:3000/auth/callback` and `https://radhikaevent.com/auth/callback` to **Redirect URLs**.
4. **Enable TOTP MFA:**
   - Go to **Authentication → Multi-Factor Authentication** and ensure **TOTP (App Authenticator)** is enabled.
5. **Verify Private Storage Bucket:**
   - Go to **Storage → Buckets** and confirm `event-gallery` exists and is marked **Private** (`public = false`).

---

## 3. Creating the First `super_admin` Account

Never register admins via a public UI. Use the provisioning script with your `.env.local` values loaded:

```powershell
# Load env vars in PowerShell, or pass them directly:
$env:NEXT_PUBLIC_SUPABASE_URL="https://YOUR-PROJECT.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="YOUR-SERVICE-ROLE-KEY"
node --experimental-strip-types scripts/create-admin.ts
```

Enter the admin email and a strong password (minimum 12 characters). On your first sign-in at `/admin`, you will be prompted at `/admin/mfa` to scan a TOTP QR code with Google Authenticator / 1Password / Authy before accessing `/admin/dashboard`.

---

## 4. Resend Email Setup & Free-Tier Limits

- **Free Tier Limits:** 3,000 emails/month, 100 emails/day.
- **Domain Verification:** In the Resend Dashboard → **Domains**, add and verify your domain (e.g., `radhikaevent.com`) with the provided SPF/DKIM DNS records. Without a verified domain, Resend's onboarding sender (`onboarding@resend.dev`) only delivers to the email address of your Resend account owner.

---

## 5. Migrations & Rollbacks

- **Rollback Migration 0002:** Run `supabase/migrations/0002_admin_dashboard_schema_and_rls.rollback.sql` in the SQL Editor.
- **Rollback Migration 0001:** Run `supabase/migrations/0001_revoke_anon_enquiries_insert.rollback.sql` in the SQL Editor.
- **Storage Reconciliation:** Run `node --experimental-strip-types scripts/reconcile-storage.ts` to inspect orphaned files or broken DB records (add `--delete-orphans` to remove orphaned files).

---

## 6. Backup, Restore & PII Retention

- **Backups:** Enable Supabase Point-in-Time Recovery (PITR) or daily automated backups on your production plan, and export periodic `pg_dump` snapshots before schema changes.
- **Customer PII Retention:** The `enquiries` table stores customer PII (`full_name`, `email`, `phone`, `location`). Define a retention policy (e.g., delete or anonymize resolved/cancelled enquiries older than 12–24 months using the dashboard Delete action or a scheduled SQL cleanup) and avoid copying enquiry PII into application logs.
