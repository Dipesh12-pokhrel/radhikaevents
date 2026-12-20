-- Migration 0001: Revoke direct anonymous/client INSERT on enquiries.
-- All public enquiry submissions must pass through the validated, rate-limited
-- server endpoint (/api/enquiries) which uses the service-role client.

drop policy if exists "Visitors can submit enquiries" on public.enquiries;

revoke insert on public.enquiries from anon, authenticated;
