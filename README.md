# Radhika Events & Co.

Next.js website and dashboard UI for Radhika Events & Co.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Production build:

```bash
npm run build
npm start
```

## Routes

- `/` — public homepage
- `/about`, `/services`, `/gallery`, `/events`, `/partners`, `/contact`
- `/events/[slug]/tickets` — ticket selection UI
- `/account` — customer account UI
- `/admin` — admin login UI
- `/admin/dashboard` — dashboard UI
- `/admin/dashboard/ticket-scanner` — scanner UI

## Deployment

Import this repository into Vercel and use the default Next.js build settings. Once the Vercel project is linked to the GitHub repository, pushes to `main` can trigger deployments. Add the custom domain through Vercel project settings and configure its DNS as instructed there.

## Current implementation status

This repository currently contains the public website and dashboard interface scaffold. The event-planning enquiry form prepares an email addressed to the company; the visitor must send it from their email client. Enquiries are not stored by the website. Login, ticket scanning, checkout, charts, and dashboard data are not connected to a backend and must not be used to process real customer data, tickets, or payments. Supabase, role-based authorization, payment-provider verification, and production security controls still need to be implemented and configured before a production launch.
