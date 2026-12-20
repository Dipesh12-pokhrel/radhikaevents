-- Rollback 0003: Revert session tracking, atomic rate limit RPC, and column grants.

revoke select on public.photos from anon;
grant select on public.photos to anon;

drop function if exists public.cleanup_expired_security_records();
alter table public.admin_audit_log drop column if exists metadata;

drop function if exists public.check_and_increment_rate_limit(text, integer, integer, integer, integer);
alter table public.rate_limits drop column if exists repeat_lockouts;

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

drop table if exists public.admin_sessions;

alter table public.admin_users
  drop column if exists password_changed_at,
  drop column if exists must_change_password,
  drop column if exists is_active;
