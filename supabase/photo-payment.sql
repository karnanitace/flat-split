-- FlatSplit: bank details for photo payment (SEPA QR codes).
--
-- IBANs live in their own table, not on profiles, because they are more sensitive:
--   * you can read your own details and those of people in your current groups.
--   * former flatmates lose access as soon as either person leaves the group.
--   * demo sessions are public, so they can only read demo accounts' details.
--   * demo accounts can't change theirs, so a visitor can't plant an IBAN for other
--     visitors to pay. They keep a sample IBAN that has no real bank behind it.
--
-- Needs secure-access-and-demo.sql to have been run first.
-- Run once in the Supabase SQL editor. Safe to re-run.

create table if not exists public.payment_details (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  iban           text not null check (iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
  account_holder text not null check (
    char_length(account_holder) between 1 and 70
    and account_holder !~ '[[:cntrl:]]'
  ),
  updated_at     timestamptz not null default now()
);

alter table public.payment_details enable row level security;

create or replace function public.can_read_payment_details(target uuid)
returns boolean
language sql security definer stable
set search_path = ''
as $$
  select target = auth.uid()
    or (
      exists (
        select 1
        from public.group_members mine
        join public.group_members theirs on theirs.group_id = mine.group_id
        where mine.user_id = auth.uid() and theirs.user_id = target
      )
      and (
        not public.is_demo_user()
        or exists (select 1 from private.demo_accounts where user_id = target)
      )
    );
$$;

revoke all on function public.can_read_payment_details(uuid) from public, anon;
grant execute on function public.can_read_payment_details(uuid) to authenticated;

revoke all on public.payment_details from anon;
grant select, insert, update, delete on public.payment_details to authenticated;

drop policy if exists "Group members can read payment details" on public.payment_details;
create policy "Group members can read payment details"
  on public.payment_details for select to authenticated
  using (public.can_read_payment_details(user_id));

drop policy if exists "Users can add own payment details" on public.payment_details;
create policy "Users can add own payment details"
  on public.payment_details for insert to authenticated
  with check (user_id = auth.uid() and not public.is_demo_user());

drop policy if exists "Users can update own payment details" on public.payment_details;
create policy "Users can update own payment details"
  on public.payment_details for update to authenticated
  using (user_id = auth.uid() and not public.is_demo_user())
  with check (user_id = auth.uid() and not public.is_demo_user());

drop policy if exists "Users can delete own payment details" on public.payment_details;
create policy "Users can delete own payment details"
  on public.payment_details for delete to authenticated
  using (user_id = auth.uid() and not public.is_demo_user());

-- Bank code 00000000 doesn't exist, so a payment to this IBAN can't reach anyone.
insert into public.payment_details (user_id, iban, account_holder)
select user_id, 'DE79000000001234567890', 'FlatSplit Demo ' || name
from private.demo_accounts
on conflict (user_id) do nothing;
