-- FlatSplit: close data exposure and protect the public demo accounts.
--
-- PART 1 applies to everyone:
--   * groups: readable only by members and the creator. Previously any logged-in
--     user could read every group, including its invite code.
--   * profiles: readable only by people you share a group with.
--   * joining a group goes through join_group(), so an invite code is required.
--   * expense splits, items and settlements can only be written to your own groups.
--   * receipts: nobody can list the bucket, and uploads go in your own folder.
--
-- PART 2 applies to the demo accounts only:
--   * password, email and phone cannot be changed.
--   * 2 receipt scans per account per 24 hours (see claim_scan).
--   * no receipt uploads, and no joining other groups by invite code.
--   * demo data is restored every hour from a snapshot taken when this file first runs.
--
-- Run this once in the Supabase SQL editor BEFORE deploying the matching app code.
-- Safe to re-run: the snapshot is only taken the first time.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- =============================================================
-- PART 1: access rules for everyone
-- =============================================================

-- Everyone whose name can appear on my screens: current members of my groups, plus
-- former members who still appear on an expense or settlement in those groups.
create or replace function public.get_my_peer_ids()
returns setof uuid
language sql security definer stable
set search_path = ''
as $$
  select auth.uid()
  union
  select gm.user_id from public.group_members gm
    where gm.group_id in (select public.get_my_group_ids())
  union
  select e.paid_by from public.expenses e
    where e.group_id in (select public.get_my_group_ids())
  union
  select es.user_id from public.expense_splits es
    join public.expenses e on e.id = es.expense_id
    where e.group_id in (select public.get_my_group_ids())
  union
  select s.from_user from public.settlements s
    where s.group_id in (select public.get_my_group_ids())
  union
  select s.to_user from public.settlements s
    where s.group_id in (select public.get_my_group_ids());
$$;

drop policy if exists "Users can read any profile" on public.profiles;
drop policy if exists "Users can read related profiles" on public.profiles;
create policy "Users can read related profiles"
  on public.profiles for select to authenticated
  using (id in (select public.get_my_peer_ids()));

-- created_by is needed: a new group is read back before its creator is a member.
drop policy if exists "Members can read their groups" on public.groups;
create policy "Members can read their groups"
  on public.groups for select to authenticated
  using (id in (select public.get_my_group_ids()) or created_by = auth.uid());

-- Direct inserts are now only for a creator joining their own new group.
-- Everyone else joins through join_group().
drop policy if exists "Authenticated users can join groups" on public.group_members;
drop policy if exists "Creators can join their own group" on public.group_members;
create policy "Creators can join their own group"
  on public.group_members for insert to authenticated
  with check (
    auth.uid() = user_id
    and group_id in (select id from public.groups where created_by = auth.uid())
  );

-- Same rule as allow-payer-selection.sql, repeated in case that file was never run.
drop policy if exists "Members can create expenses" on public.expenses;
create policy "Members can create expenses"
  on public.expenses for insert to authenticated
  with check (
    group_id in (select public.get_my_group_ids())
    and paid_by in (
      select user_id from public.group_members
      where group_id = expenses.group_id
    )
  );

drop policy if exists "Members can create expense splits" on public.expense_splits;
create policy "Members can create expense splits"
  on public.expense_splits for insert to authenticated
  with check (
    expense_id in (
      select id from public.expenses
      where group_id in (select public.get_my_group_ids())
    )
  );

drop policy if exists "Members can create expense items" on public.expense_items;
create policy "Members can create expense items"
  on public.expense_items for insert to authenticated
  with check (
    expense_id in (
      select id from public.expenses
      where group_id in (select public.get_my_group_ids())
    )
  );

drop policy if exists "Members can create settlements" on public.settlements;
create policy "Members can create settlements"
  on public.settlements for insert to authenticated
  with check (
    auth.uid() = from_user
    and group_id in (select public.get_my_group_ids())
  );

-- =============================================================
-- PART 2: demo accounts
-- =============================================================

create table if not exists private.demo_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name    text not null
);

insert into private.demo_accounts (user_id, name)
select p.id, p.name
from public.profiles p
where p.email in ('abc@gmail.com', 'xyz@gmail.com')
on conflict (user_id) do nothing;

create or replace function public.is_demo_user()
returns boolean
language sql security definer stable
set search_path = ''
as $$
  select exists (select 1 from private.demo_accounts where user_id = auth.uid());
$$;

-- Snapshot of the demo flat. Skipped on re-run because the tables already exist.
create table if not exists private.demo_seed_members as
  select * from public.group_members
  where group_id = 'b69f84c0-97db-49c0-b4e3-4e40f7f63332';

create table if not exists private.demo_seed_expenses as
  select * from public.expenses
  where group_id = 'b69f84c0-97db-49c0-b4e3-4e40f7f63332';

create table if not exists private.demo_seed_splits as
  select * from public.expense_splits
  where expense_id in (select id from private.demo_seed_expenses);

create table if not exists private.demo_seed_items as
  select * from public.expense_items
  where expense_id in (select id from private.demo_seed_expenses);

create table if not exists private.demo_seed_settlements as
  select * from public.settlements
  where group_id = 'b69f84c0-97db-49c0-b4e3-4e40f7f63332';

-- Groups the demo accounts owned before going public. The reset never deletes these.
create table if not exists private.demo_seed_groups as
  select id from public.groups
  where created_by in (select user_id from private.demo_accounts);

create table if not exists private.demo_scans (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Joins a group by invite code without exposing the groups table.
create or replace function public.join_group(code text)
returns json
language plpgsql security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  if auth.uid() is null then
    return json_build_object('status', 'unauthenticated');
  end if;

  -- A demo session is public, so a real group must never be opened to it.
  if public.is_demo_user() then
    return json_build_object('status', 'demo');
  end if;

  select id into target from public.groups where invite_code = upper(trim(code));
  if target is null then
    return json_build_object('status', 'invalid');
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (target, auth.uid(), 'member')
  on conflict (group_id, user_id) do nothing;

  if not found then
    return json_build_object('status', 'already_member');
  end if;

  return json_build_object('status', 'joined', 'group_id', target);
end;
$$;

-- Records a scan and says whether it may go ahead. Only demo accounts are limited.
-- The count is per account and shared by every visitor using that account.
create or replace function public.claim_scan()
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  scan_limit constant int := 2;
begin
  if auth.uid() is null then
    return false;
  end if;

  if not public.is_demo_user() then
    return true;
  end if;

  -- Serialises concurrent scans so they cannot both pass the count below.
  perform pg_advisory_xact_lock(hashtext('demo_scan'));

  if (
    select count(*) from private.demo_scans
    where user_id = auth.uid() and created_at > now() - interval '24 hours'
  ) >= scan_limit then
    return false;
  end if;

  insert into private.demo_scans (user_id) values (auth.uid());
  return true;
end;
$$;

-- Supabase Auth writes to auth.users directly, so RLS cannot protect these columns.
-- The change is dropped silently: raising an error here would surface as a 500.
create or replace function private.keep_demo_credentials()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from private.demo_accounts where user_id = old.id) then
    new.encrypted_password := old.encrypted_password;
    new.email := old.email;
    new.phone := old.phone;
  end if;
  return new;
end;
$$;

drop trigger if exists keep_demo_credentials on auth.users;
create trigger keep_demo_credentials
  before update of encrypted_password, email, phone on auth.users
  for each row execute function private.keep_demo_credentials();

create or replace function private.reset_demo_data()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  demo_group constant uuid := 'b69f84c0-97db-49c0-b4e3-4e40f7f63332';
begin
  -- Groups visitors created. Cascades to their members and expenses.
  delete from public.groups
  where created_by in (select user_id from private.demo_accounts)
    and id not in (select id from private.demo_seed_groups);

  -- Cascades to splits and items.
  delete from public.expenses where group_id = demo_group;
  delete from public.settlements where group_id = demo_group;
  delete from public.group_members where group_id = demo_group;

  insert into public.group_members select * from private.demo_seed_members;
  insert into public.expenses select * from private.demo_seed_expenses;
  insert into public.expense_splits select * from private.demo_seed_splits;
  insert into public.expense_items select * from private.demo_seed_items;
  insert into public.settlements select * from private.demo_seed_settlements;

  update public.profiles p
  set name = d.name, avatar_url = null
  from private.demo_accounts d
  where p.id = d.user_id;

  delete from private.demo_scans where created_at < now() - interval '2 days';
end;
$$;

-- Supabase grants new functions to anon by default, so grant these explicitly.
revoke all on function public.get_my_peer_ids() from public, anon;
revoke all on function public.is_demo_user() from public, anon;
revoke all on function public.join_group(text) from public, anon;
revoke all on function public.claim_scan() from public, anon;
grant execute on function public.get_my_peer_ids() to authenticated;
grant execute on function public.is_demo_user() to authenticated;
grant execute on function public.join_group(text) to authenticated;
grant execute on function public.claim_scan() to authenticated;

-- =============================================================
-- Receipt storage
-- =============================================================

-- Files keep working through their public URLs. This only stops listing the bucket.
drop policy if exists "Public receipt read access" on storage.objects;
drop policy if exists "Users can read own receipts" on storage.objects;
create policy "Users can read own receipts"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload receipts" on storage.objects;
create policy "Users can upload receipts"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not public.is_demo_user()
  );

-- =============================================================
-- Hourly reset. Keep this last: it needs the pg_cron extension.
-- =============================================================

create extension if not exists pg_cron;

select cron.schedule('reset-demo-data', '0 * * * *', 'select private.reset_demo_data()');
