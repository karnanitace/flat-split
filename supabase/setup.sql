-- =============================================================
-- FlatSplit – Supabase Database Setup Script
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor)
-- =============================================================
-- STEP 1: Create ALL tables first (no policies yet)
-- =============================================================

-- 1. PROFILES
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null,
  email       text not null,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2. GROUPS
create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  invite_code text unique default upper(substr(md5(random()::text), 1, 6)),
  created_by  uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- 3. GROUP MEMBERS
create table if not exists public.group_members (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references auth.users(id)  on delete cascade,
  role       text not null default 'member' check (role in ('admin', 'member')),
  joined_at  timestamptz not null default now(),
  unique (group_id, user_id)
);

-- 4. EXPENSES
create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups(id) on delete cascade,
  paid_by      uuid not null references auth.users(id)  on delete cascade,
  description  text not null,
  total_amount numeric not null,
  split_type   text not null default 'equal' check (split_type in ('equal', 'exact', 'percentage', 'items')),
  receipt_url  text,
  store_name   text,
  created_at   timestamptz not null default now()
);

-- 5. EXPENSE SPLITS
create table if not exists public.expense_splits (
  id          uuid primary key default gen_random_uuid(),
  expense_id  uuid not null references public.expenses(id) on delete cascade,
  user_id     uuid not null references auth.users(id)      on delete cascade,
  amount_owed numeric not null,
  created_at  timestamptz not null default now()
);

-- 6. EXPENSE ITEMS
create table if not exists public.expense_items (
  id         uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  item_name  text not null,
  price      numeric not null,
  quantity   int not null default 1,
  created_at timestamptz not null default now()
);

-- 7. SETTLEMENTS
create table if not exists public.settlements (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  from_user  uuid not null references auth.users(id)    on delete cascade,
  to_user    uuid not null references auth.users(id)    on delete cascade,
  amount     numeric not null,
  settled_at timestamptz not null default now()
);

-- =============================================================
-- STEP 2: Enable RLS on all tables
-- =============================================================

alter table public.profiles       enable row level security;
alter table public.groups          enable row level security;
alter table public.group_members   enable row level security;
alter table public.expenses        enable row level security;
alter table public.expense_splits  enable row level security;
alter table public.expense_items   enable row level security;
alter table public.settlements     enable row level security;

-- =============================================================
-- STEP 2.5: Helper function to avoid infinite recursion
-- A security-definer function bypasses RLS, so policies on
-- group_members can safely call it without self-referencing.
-- =============================================================

create or replace function public.get_my_group_ids()
returns setof uuid as $$
  select group_id from public.group_members where user_id = auth.uid();
$$ language sql security definer stable;

-- =============================================================
-- STEP 3: Create RLS policies (all tables exist now)
-- =============================================================

-- PROFILES policies
create policy "Users can read any profile"
  on public.profiles for select using (true);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

-- GROUPS policies
create policy "Members can read their groups"
  on public.groups for select
  using (
    id in (select public.get_my_group_ids())
    or invite_code is not null
  );

create policy "Authenticated users can create groups"
  on public.groups for insert
  with check (auth.uid() = created_by);

-- GROUP MEMBERS policies
create policy "Members can read group members"
  on public.group_members for select
  using (group_id in (select public.get_my_group_ids()));

create policy "Authenticated users can join groups"
  on public.group_members for insert
  with check (auth.uid() = user_id);

create policy "Members can leave groups"
  on public.group_members for delete
  using (auth.uid() = user_id);

-- EXPENSES policies
create policy "Members can read group expenses"
  on public.expenses for select
  using (group_id in (select public.get_my_group_ids()));

create policy "Members can create expenses"
  on public.expenses for insert
  with check (auth.uid() = paid_by);

create policy "Payer can delete own expenses"
  on public.expenses for delete
  using (auth.uid() = paid_by);

-- EXPENSE SPLITS policies
create policy "Members can read expense splits"
  on public.expense_splits for select
  using (
    expense_id in (
      select id from public.expenses
      where group_id in (select public.get_my_group_ids())
    )
  );

create policy "Members can create expense splits"
  on public.expense_splits for insert
  with check (true);

-- EXPENSE ITEMS policies
create policy "Members can read expense items"
  on public.expense_items for select
  using (
    expense_id in (
      select id from public.expenses
      where group_id in (select public.get_my_group_ids())
    )
  );

create policy "Members can create expense items"
  on public.expense_items for insert
  with check (true);

-- SETTLEMENTS policies
create policy "Members can read settlements"
  on public.settlements for select
  using (group_id in (select public.get_my_group_ids()));

create policy "Members can create settlements"
  on public.settlements for insert
  with check (auth.uid() = from_user);

-- =============================================================
-- STEP 4: Signup trigger – auto-create profile on new user
-- =============================================================

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================
-- STEP 5: Storage bucket for receipts
-- =============================================================

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', true)
on conflict (id) do nothing;

create policy "Users can upload receipts"
  on storage.objects for insert
  with check (
    bucket_id = 'receipts'
    and auth.role() = 'authenticated'
  );

create policy "Public receipt read access"
  on storage.objects for select
  using (bucket_id = 'receipts');

-- =============================================================
-- Done! All tables, RLS policies, trigger, and storage are set.
-- =============================================================
