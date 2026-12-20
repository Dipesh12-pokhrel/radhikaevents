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
   - Open your Supabase Project Dashboard → **Project Settings → API / Data API**.
   - Copy **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`.
   - Copy **anon / publishable** key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Copy **service_role / secret** key → `SUPABASE_SERVICE_ROLE_KEY` (keep server-only!).
2. **Apply Database Schema & Migrations (TEST project first):**
   - Open **SQL Editor** in Supabase.
   - Run `supabase/schema.sql` (if fresh project).
   - Run `supabase/migrations/0001_revoke_anon_enquiries_insert.sql`.
   - Run `supabase/migrations/0002_admin_dashboard_schema_and_rls.sql`.
   - Run `supabase/migrations/0003_auth_hardening_sessions_and_audit.sql`.
3. **Hardening Auth in Supabase Dashboard:**
   - **Authentication → Providers → Email:** Disable **"Allow new users to sign up"**.
   - **Authentication → Attack Protection / Bot & Abuse Protection:** Enable **Supabase CAPTCHA** (Turnstile) and tighten rate limits so direct calls to Supabase Auth cannot bypass app-level throttling.
   - **Authentication → Sessions / JWT:** Set JWT expiry to **900 seconds (15 minutes)** and configure short session timeouts.
   - **Authentication → Multi-Factor:** Ensure **TOTP (App Authenticator)** is enabled.
   - **Note:** Forgot-password / email reset and OAuth/magic links are intentionally disabled. Recovery is performed only via the local CLI script `scripts/reset-admin-password.ts`.
4. **Verify Private Storage Bucket:**
   - Go to **Storage → Buckets** and confirm `event-gallery` exists and is marked **Private** (`public = false`).

---

## 3. Seeding & Recovering the `super_admin` Account (CLI Only)

Never register admins via a public UI. Use the idempotent seeding script:

```powershell
$env:ADMIN_EMAIL="admin@example.com"
$env:ADMIN_PASSWORD="a-unique-14-plus-char-passphrase"
node --experimental-strip-types scripts/seed-admin.ts
```

- Refuses to run in production (`NODE_ENV=production`) unless `--confirm-production` is passed.
- Sets `must_change_password = true`, forcing a password change on first login at `/admin/change-password`, followed by TOTP MFA enrollment at `/admin/mfa`.

### Local CLI Password Recovery
If an admin is locked out or forgets their password, recover locally via CLI (never over HTTP):

```powershell
$env:ADMIN_EMAIL="admin@example.com"
$env:ADMIN_PASSWORD="a-new-unique-14-plus-char-passphrase"
node --experimental-strip-types scripts/reset-admin-password.ts
```

This enforces the 14+ char / breached-password policy, sets `must_change_password = true`, revokes all active server sessions, and logs an audit entry.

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
