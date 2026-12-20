-- Migration 0002: Admin dashboard schema, strict super_admin RLS,
-- gallery migration (preserving old content_items), and private storage bucket.
-- Additive and reversible.

-- 1. Strict super_admin helper (other roles remain in admin_users table but get no access).
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
      and role = 'super_admin'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin();
$$;

create or replace function public.can_manage_enquiries()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin();
$$;

revoke all on function public.is_super_admin() from public, anon, authenticated;
grant execute on function public.is_super_admin() to authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.can_manage_enquiries() from public, anon, authenticated;
grant execute on function public.can_manage_enquiries() to authenticated;

-- Tighten content_items write policies to super_admin only.
drop policy if exists "Admins can create content" on public.content_items;
create policy "Admins can create content"
on public.content_items for insert to authenticated
with check ((select public.is_super_admin()));

drop policy if exists "Admins can update content" on public.content_items;
create policy "Admins can update content"
on public.content_items for update to authenticated
using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

drop policy if exists "Admins can delete content" on public.content_items;
create policy "Admins can delete content"
on public.content_items for delete to authenticated
using ((select public.is_super_admin()));

-- 2. Categories table
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at
before update on public.categories
for each row execute function public.set_updated_at();

alter table public.categories enable row level security;

drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories"
on public.categories for select to anon, authenticated
using (true);

drop policy if exists "Super admins can manage categories" on public.categories;
create policy "Super admins can manage categories"
on public.categories for all to authenticated
using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

revoke all on public.categories from anon, authenticated;
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;

-- 3. Photos table
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text check (description is null or char_length(description) <= 2000),
  image_path text not null check (char_length(image_path) between 5 and 500),
  thumbnail_path text check (thumbnail_path is null or char_length(thumbnail_path) <= 500),
  category_id uuid not null references public.categories(id) on delete restrict,
  event_name text check (event_name is null or char_length(event_name) <= 160),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists photos_category_id_idx on public.photos (category_id);
create index if not exists photos_is_published_idx on public.photos (is_published);
create index if not exists photos_created_at_idx on public.photos (created_at desc);
create index if not exists photos_title_search_idx on public.photos using gin (to_tsvector('simple', title));
create index if not exists photos_title_prefix_idx on public.photos (lower(title) text_pattern_ops);

drop trigger if exists photos_set_updated_at on public.photos;
create trigger photos_set_updated_at
before update on public.photos
for each row execute function public.set_updated_at();

alter table public.photos enable row level security;

drop policy if exists "Public can read published photos" on public.photos;
create policy "Public can read published photos"
on public.photos for select to anon, authenticated
using (is_published = true);

drop policy if exists "Super admins can read all photos" on public.photos;
create policy "Super admins can read all photos"
on public.photos for select to authenticated
using ((select public.is_super_admin()));

drop policy if exists "Super admins can insert photos" on public.photos;
create policy "Super admins can insert photos"
on public.photos for insert to authenticated
with check ((select public.is_super_admin()));

drop policy if exists "Super admins can update photos" on public.photos;
create policy "Super admins can update photos"
on public.photos for update to authenticated
using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

drop policy if exists "Super admins can delete photos" on public.photos;
create policy "Super admins can delete photos"
on public.photos for delete to authenticated
using ((select public.is_super_admin()));

revoke all on public.photos from anon, authenticated;
grant select on public.photos to anon, authenticated;
grant insert, update, delete on public.photos to authenticated;

-- 4. Additive updates to enquiries table
alter table public.enquiries drop constraint if exists enquiries_status_check;
alter table public.enquiries
  add constraint enquiries_status_check
  check (status in ('new', 'read', 'contacted', 'in_discussion', 'confirmed', 'completed', 'cancelled'));

alter table public.enquiries
  add column if not exists admin_notes text check (admin_notes is null or char_length(admin_notes) <= 5000),
  add column if not exists email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  add column if not exists email_attempts integer not null default 0 check (email_attempts >= 0),
  add column if not exists email_last_error text check (email_last_error is null or char_length(email_last_error) <= 1000),
  add column if not exists idempotency_key text unique check (idempotency_key is null or char_length(idempotency_key) <= 128);

drop policy if exists "Admins can delete enquiries" on public.enquiries;
create policy "Admins can delete enquiries"
on public.enquiries for delete to authenticated
using ((select public.is_super_admin()));

grant update (status, admin_notes, email_status, email_attempts, email_last_error)
  on public.enquiries to authenticated;
grant delete on public.enquiries to authenticated;

-- 5. Immutable Admin Audit Log
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 2 and 80),
  entity text not null check (char_length(entity) between 2 and 80),
  entity_id text check (entity_id is null or char_length(entity_id) <= 128),
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_at_idx on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;

drop policy if exists "Super admins can read audit log" on public.admin_audit_log;
create policy "Super admins can read audit log"
on public.admin_audit_log for select to authenticated
using ((select public.is_super_admin()));

revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;

-- 6. Persistent Rate Limits (service-role only; zero anon/authenticated access)
create table if not exists public.rate_limits (
  key text primary key,
  attempts integer not null default 0 check (attempts >= 0),
  window_start timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- 7. Migrate existing gallery content_items into categories + photos (non-destructive)
insert into public.categories (name, slug)
select distinct
  coalesce(nullif(trim(category), ''), 'Uncategorized') as name,
  coalesce(
    nullif(trim(both '-' from regexp_replace(lower(coalesce(nullif(trim(category), ''), 'Uncategorized')), '[^a-z0-9]+', '-', 'g')), ''),
    'uncategorized'
  ) as slug
from public.content_items
where section = 'gallery'
on conflict (slug) do nothing;

insert into public.photos (title, description, image_path, category_id, is_published, created_at, updated_at)
select
  ci.title,
  coalesce(ci.description, ci.summary),
  ci.image_url,
  c.id,
  ci.published,
  ci.created_at,
  ci.updated_at
from public.content_items ci
join public.categories c
  on c.slug = coalesce(
    nullif(trim(both '-' from regexp_replace(lower(coalesce(nullif(trim(ci.category), ''), 'Uncategorized')), '[^a-z0-9]+', '-', 'g')), ''),
    'uncategorized'
  )
where ci.section = 'gallery'
  and ci.image_url is not null
  and char_length(ci.image_url) between 5 and 500
  and not exists (
    select 1 from public.photos p
    where p.title = ci.title and p.image_path = ci.image_url
  );

-- 8. Private Storage Bucket & Policies (event-gallery)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-gallery',
  'event-gallery',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Super admins can read event-gallery" on storage.objects;
create policy "Super admins can read event-gallery"
on storage.objects for select to authenticated
using (bucket_id = 'event-gallery' and (select public.is_super_admin()));

drop policy if exists "Super admins can upload event-gallery" on storage.objects;
create policy "Super admins can upload event-gallery"
on storage.objects for insert to authenticated
with check (bucket_id = 'event-gallery' and (select public.is_super_admin()));

drop policy if exists "Super admins can update event-gallery" on storage.objects;
create policy "Super admins can update event-gallery"
on storage.objects for update to authenticated
using (bucket_id = 'event-gallery' and (select public.is_super_admin()))
with check (bucket_id = 'event-gallery' and (select public.is_super_admin()));

drop policy if exists "Super admins can delete event-gallery" on storage.objects;
create policy "Super admins can delete event-gallery"
on storage.objects for delete to authenticated
using (bucket_id = 'event-gallery' and (select public.is_super_admin()));
