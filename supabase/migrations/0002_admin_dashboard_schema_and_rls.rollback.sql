-- Rollback 0002: Revert schema additions from 0002.
-- Note: Does not touch existing content_items rows.

drop policy if exists "Super admins can delete event-gallery" on storage.objects;
drop policy if exists "Super admins can update event-gallery" on storage.objects;
drop policy if exists "Super admins can upload event-gallery" on storage.objects;
drop policy if exists "Super admins can read event-gallery" on storage.objects;

drop table if exists public.rate_limits;
drop table if exists public.admin_audit_log;

drop policy if exists "Admins can delete enquiries" on public.enquiries;
revoke delete on public.enquiries from authenticated;
revoke update (admin_notes, email_status, email_attempts, email_last_error) on public.enquiries from authenticated;

alter table public.enquiries
  drop column if exists idempotency_key,
  drop column if exists email_last_error,
  drop column if exists email_attempts,
  drop column if exists email_status,
  drop column if exists admin_notes;

alter table public.enquiries drop constraint if exists enquiries_status_check;
alter table public.enquiries
  add constraint enquiries_status_check
  check (status in ('new', 'contacted', 'in_discussion', 'confirmed', 'completed', 'cancelled'));

drop table if exists public.photos;
drop table if exists public.categories;

drop function if exists public.is_super_admin();
