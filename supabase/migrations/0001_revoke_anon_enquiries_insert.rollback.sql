-- Rollback 0001: Restore direct anon/authenticated INSERT policy on enquiries.

grant insert (
  full_name,
  email,
  phone,
  event_type,
  event_date,
  expected_guests,
  location,
  estimated_budget_npr,
  requirements
) on public.enquiries to anon, authenticated;

drop policy if exists "Visitors can submit enquiries" on public.enquiries;
create policy "Visitors can submit enquiries"
on public.enquiries for insert to anon, authenticated
with check (
  char_length(trim(full_name)) >= 2
  and char_length(trim(email)) between 5 and 254
  and char_length(trim(phone)) between 7 and 40
);
