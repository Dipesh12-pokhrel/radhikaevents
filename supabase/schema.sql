create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  role text not null default 'super_admin'
    check (role in ('super_admin', 'event_manager', 'ticket_staff', 'editor', 'enquiry_manager')),
  created_at timestamptz not null default now()
);

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  phone text not null check (char_length(phone) between 7 and 40),
  event_type text not null check (char_length(event_type) between 2 and 80),
  event_date date,
  expected_guests integer check (expected_guests is null or expected_guests between 1 and 1000000),
  location text check (location is null or char_length(location) <= 200),
  estimated_budget_npr bigint check (estimated_budget_npr is null or estimated_budget_npr between 0 and 100000000000),
  requirements text check (requirements is null or char_length(requirements) <= 5000),
  status text not null default 'new'
    check (status in ('new', 'contacted', 'in_discussion', 'confirmed', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists enquiries_created_at_idx on public.enquiries (created_at desc);
create index if not exists enquiries_status_idx on public.enquiries (status);

create or replace function public.is_admin()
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
  );
$$;

create or replace function public.can_manage_enquiries()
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
      and role in ('super_admin', 'enquiry_manager')
  );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists enquiries_set_updated_at on public.enquiries;
create trigger enquiries_set_updated_at
before update on public.enquiries
for each row execute function public.set_updated_at();

alter table public.admin_users enable row level security;
alter table public.enquiries enable row level security;

drop policy if exists "Admins can read their own role" on public.admin_users;
create policy "Admins can read their own role"
on public.admin_users for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Visitors can submit enquiries" on public.enquiries;
create policy "Visitors can submit enquiries"
on public.enquiries for insert to anon, authenticated
with check (
  char_length(trim(full_name)) >= 2
  and char_length(trim(email)) between 5 and 254
  and char_length(trim(phone)) between 7 and 40
);

drop policy if exists "Admins can read enquiries" on public.enquiries;
create policy "Admins can read enquiries"
on public.enquiries for select to authenticated
using ((select public.can_manage_enquiries()));

drop policy if exists "Admins can update enquiries" on public.enquiries;
create policy "Admins can update enquiries"
on public.enquiries for update to authenticated
using ((select public.can_manage_enquiries()))
with check ((select public.can_manage_enquiries()));

revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;
revoke all on public.enquiries from anon, authenticated;
grant insert (full_name, email, phone, event_type, event_date, expected_guests, location, estimated_budget_npr, requirements)
on public.enquiries to anon, authenticated;
grant select on public.enquiries to authenticated;
grant update (status) on public.enquiries to authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.can_manage_enquiries() from public, anon, authenticated;
grant execute on function public.can_manage_enquiries() to authenticated;

create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('homepage', 'about', 'services', 'gallery', 'events', 'partners', 'testimonials')),
  title text not null check (char_length(title) between 2 and 160),
  slug text not null check (char_length(slug) between 2 and 180),
  summary text check (summary is null or char_length(summary) <= 500),
  description text check (description is null or char_length(description) <= 10000),
  image_url text check (image_url is null or char_length(image_url) <= 2048),
  category text check (category is null or char_length(category) <= 100),
  event_date date,
  event_time text check (event_time is null or char_length(event_time) <= 50),
  venue text check (venue is null or char_length(venue) <= 250),
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(section, slug)
);

create index if not exists content_items_public_idx on public.content_items (section, published, sort_order);
drop trigger if exists content_items_set_updated_at on public.content_items;
create trigger content_items_set_updated_at
before update on public.content_items
for each row execute function public.set_updated_at();

alter table public.content_items enable row level security;
drop policy if exists "Visitors can read published content" on public.content_items;
create policy "Visitors can read published content"
on public.content_items for select to anon, authenticated
using (published);

drop policy if exists "Admins can read all content" on public.content_items;
create policy "Admins can read all content"
on public.content_items for select to authenticated
using ((select public.is_admin()));

drop policy if exists "Admins can create content" on public.content_items;
create policy "Admins can create content"
on public.content_items for insert to authenticated
with check (
  (select public.is_admin())
  and (
    section = 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor', 'event_manager')
    )
    or section <> 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor')
    )
  )
);

drop policy if exists "Admins can update content" on public.content_items;
create policy "Admins can update content"
on public.content_items for update to authenticated
using (
  (select public.is_admin())
  and (
    section = 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor', 'event_manager')
    )
    or section <> 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor')
    )
  )
)
with check (
  (select public.is_admin())
  and (
    section = 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor', 'event_manager')
    )
    or section <> 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor')
    )
  )
);

drop policy if exists "Admins can delete content" on public.content_items;
create policy "Admins can delete content"
on public.content_items for delete to authenticated
using (
  (select public.is_admin())
  and (
    section = 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor', 'event_manager')
    )
    or section <> 'events' and exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid()) and role in ('super_admin', 'editor')
    )
  )
);

revoke all on public.content_items from anon, authenticated;
grant select on public.content_items to anon, authenticated;
grant insert, update, delete on public.content_items to authenticated;

insert into public.content_items (section, title, slug, summary, image_url, published, sort_order)
values
  ('services', 'Corporate Events', 'corporate-events', 'Purposeful gatherings that strengthen brands and bring people together.', 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=85', true, 1),
  ('services', 'Concerts & Live Music', 'concerts-live-music', 'Immersive productions, expertly managed from stage to audience.', 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=85', true, 2),
  ('services', 'Weddings & Celebrations', 'weddings-celebrations', 'Personal celebrations shaped with warmth, beauty and intention.', 'https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=85', true, 3),
  ('services', 'Grand Openings & Inaugurations', 'grand-openings', 'Memorable launches that place every brand in the spotlight.', 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=85', true, 4),
  ('services', 'Event Production & Decoration', 'event-production-decoration', 'Creative direction, decor, staging and technical production.', 'https://images.unsplash.com/photo-1507504031003-b417219a0fde?auto=format&fit=crop&w=1200&q=85', true, 5),
  ('homepage', 'Creating Moments. Crafting Memories.', 'hero', 'From grand celebrations to intimate gatherings, we bring your vision to life with creativity, precision, and excellence.', 'https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1800&q=90', true, 1),
  ('about', 'Rooted in Butwal. Built around you.', 'our-story', 'Radhika Events & Co. creates considered, memorable experiences across Nepal.', 'https://images.unsplash.com/photo-1507504031003-b417219a0fde?auto=format&fit=crop&w=1000&q=85', true, 1)
on conflict (section, slug) do nothing;
