-- Migration 0003: Auth hardening — admin_users flags, server-side admin_sessions,
-- atomic rate-limit RPC, column-level public photo grants, and audit metadata.
-- Additive and reversible.

-- 1. Admin user status & forced password rotation
alter table public.admin_users
  add column if not exists is_active boolean not null default true,
  add column if not exists must_change_password boolean not null default false,
  add column if not exists password_changed_at timestamptz;

-- 2. Server-side admin_sessions (30m idle, 8h absolute, revocation, re-auth window)
create table if not exists public.admin_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  user_agent_hash text not null check (char_length(user_agent_hash) = 64),
  user_agent_summary text check (user_agent_summary is null or char_length(user_agent_summary) <= 200),
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '8 hours'),
  reauth_at timestamptz,
  revoked_at timestamptz
);

create index if not exists admin_sessions_user_id_idx on public.admin_sessions (user_id, revoked_at);
create index if not exists admin_sessions_expires_at_idx on public.admin_sessions (expires_at);

alter table public.admin_sessions enable row level security;

drop policy if exists "Super admins can read own sessions" on public.admin_sessions;
create policy "Super admins can read own sessions"
on public.admin_sessions for select to authenticated
using (user_id = (select auth.uid()) and (select public.is_super_admin()));

revoke all on public.admin_sessions from anon, authenticated;
grant select on public.admin_sessions to authenticated;

-- 3. Strengthen is_super_admin() to verify is_active AND an active non-revoked session
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = auth.uid()
      and au.role = 'super_admin'
      and au.is_active = true
      and exists (
        select 1
        from public.admin_sessions s
        where s.user_id = au.user_id
          and s.revoked_at is null
          and s.expires_at > now()
          and s.last_active_at > now() - interval '30 minutes'
      )
  );
$$;

-- 4. Atomic rate limiting with progressive lockout
alter table public.rate_limits
  add column if not exists repeat_lockouts integer not null default 0 check (repeat_lockouts >= 0);

create or replace function public.check_and_increment_rate_limit(
  p_key text,
  p_max_attempts integer,
  p_window_seconds integer,
  p_lockout_base_seconds integer,
  p_max_lockout_seconds integer
)
returns table (
  allowed boolean,
  retry_after_seconds integer,
  remaining integer,
  just_locked boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_row public.rate_limits%rowtype;
  v_attempts integer;
  v_window_start timestamptz;
  v_locked_until timestamptz;
  v_repeat_lockouts integer;
  v_lock_seconds integer;
  v_just_locked boolean := false;
begin
  insert into public.rate_limits (key, attempts, window_start, updated_at)
  values (p_key, 0, v_now, v_now)
  on conflict (key) do nothing;

  select * into v_row
  from public.rate_limits
  where key = p_key
  for update;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return query select
      false,
      greatest(1, ceil(extract(epoch from (v_row.locked_until - v_now)))::integer),
      0,
      false;
    return;
  end if;

  if v_row.window_start + make_interval(secs => p_window_seconds) <= v_now then
    v_attempts := 1;
    v_window_start := v_now;
    v_locked_until := null;
    v_repeat_lockouts := case when v_row.locked_until is not null then v_row.repeat_lockouts else 0 end;
  else
    v_attempts := v_row.attempts + 1;
    v_window_start := v_row.window_start;
    v_locked_until := null;
    v_repeat_lockouts := v_row.repeat_lockouts;
  end if;

  if v_attempts >= p_max_attempts then
    v_repeat_lockouts := v_repeat_lockouts + 1;
    v_lock_seconds := least(
      p_max_lockout_seconds,
      p_lockout_base_seconds * power(2, least(10, (v_attempts - p_max_attempts) + greatest(0, v_repeat_lockouts - 1)))::integer
    );
    v_locked_until := v_now + make_interval(secs => v_lock_seconds);
    v_just_locked := true;

    update public.rate_limits
    set attempts = v_attempts,
        window_start = v_window_start,
        locked_until = v_locked_until,
        repeat_lockouts = v_repeat_lockouts,
        updated_at = v_now
    where key = p_key;

    return query select false, v_lock_seconds, 0, v_just_locked;
    return;
  end if;

  update public.rate_limits
  set attempts = v_attempts,
      window_start = v_window_start,
      locked_until = null,
      repeat_lockouts = v_repeat_lockouts,
      updated_at = v_now
  where key = p_key;

  return query select true, 0, greatest(0, p_max_attempts - v_attempts), false;
end;
$$;

revoke all on function public.check_and_increment_rate_limit(text, integer, integer, integer, integer) from public, anon, authenticated;

-- 5. Audit log metadata + retention cleanup function
alter table public.admin_audit_log
  add column if not exists metadata jsonb;

create or replace function public.cleanup_expired_security_records()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rate_limits
  where updated_at < now() - interval '7 days';

  delete from public.admin_sessions
  where (expires_at < now() - interval '30 days')
     or (revoked_at is not null and revoked_at < now() - interval '30 days');

  delete from public.admin_audit_log
  where created_at < now() - interval '365 days';
end;
$$;

revoke all on function public.cleanup_expired_security_records() from public, anon, authenticated;

-- 6. Column-level least-privilege grants on photos (hide created_by from anon)
revoke select on public.photos from anon;
grant select (
  id,
  title,
  description,
  image_path,
  thumbnail_path,
  category_id,
  event_name,
  is_published,
  created_at,
  updated_at
) on public.photos to anon;
