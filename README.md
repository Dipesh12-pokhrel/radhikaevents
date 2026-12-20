# Radhika Events & Co.

Next.js website for Radhika Events & Co., Butwal, Nepal. Payment processing is intentionally not included.

## Run locally

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Configure Supabase

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the Supabase project API settings. Do not use a service-role key in the browser or commit credentials.
4. Run `supabase/schema.sql` in the Supabase SQL Editor.
5. In Supabase Authentication, invite/create the first admin user and disable public sign-ups.
6. Promote that Auth user to Super Admin in the SQL Editor, replacing the email:

   ```sql
   insert into public.admin_users (user_id, email, role)
   select id, email, 'super_admin'
   from auth.users
   where lower(email) = lower('admin@example.com')
   on conflict (user_id) do update set role = 'super_admin';
   ```

7. In Supabase Authentication URL settings, add the local and production `/auth/callback` URLs to the allowed redirect URLs.

Admin login is at `/admin`. The dashboard verifies the Supabase session and requires an `admin_users` role row. Password reset uses Supabase Auth email delivery.

## Enquiries

The public enquiry form stores submissions in Supabase. Authorized Super Admins and Enquiry Managers can view, search, and update enquiry statuses at `/admin/dashboard/enquiries`. Without Supabase configuration and the schema, the form returns an error rather than showing a false success.

## Deploy to Vercel

Import the GitHub repository into Vercel, add the two public Supabase environment variables, and deploy. Add the production `/auth/callback` URL to Supabase Auth settings. Configure `radhikaevent.com` in Vercel and set DNS records as instructed by Vercel.

## Current implementation

The public pages use published Supabase CMS entries for homepage/about content, services, events, gallery, partners, and testimonials. Admins can create, edit, publish, reorder, and delete those entries. The contact form stores event enquiries; Super Admins and Enquiry Managers can search and update their statuses. Admin access uses Supabase Auth sessions and the `admin_users` role table. The logo, social links, and floating WhatsApp contact panel are included.

Ticket inventory, QR ticket issuance/check-in, customer accounts, media uploads, reporting, and notification workflows are not implemented yet. Ticket routes do not take payment or confirm a ticket. Payment processing is intentionally excluded. Configure Supabase and complete the SQL setup before using the admin area or accepting live enquiries.
