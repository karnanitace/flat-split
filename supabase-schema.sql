-- ============================================
-- FlatSplit – Supabase Database Schema
-- ============================================

-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- ============================================
-- 1. PROFILES (linked to auth.users)
-- ============================================
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  name text not null,
  email text not null,
  avatar_url text,
  created_at timestamptz default now() not null
);

alter table public.profiles enable row level security;

create policy "Users can view all profiles"
  on public.profiles for select using (true);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================
-- 2. GROUPS
-- ============================================
create table public.groups (
  id uuid default uuid_generate_v4() primary key,
  name text not null,
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  invite_code text unique default encode(gen_random_bytes(6), 'hex'),
  created_at timestamptz default now() not null
);

alter table public.groups enable row level security;

create policy "Group members can view group"
  on public.groups for select using (
    exists (
      select 1 from public.group_members
      where group_members.group_id = groups.id
      and group_members.user_id = auth.uid()
    )
  );

create policy "Authenticated users can create groups"
  on public.groups for insert with check (auth.uid() = created_by);

create policy "Group creator can update"
  on public.groups for update using (auth.uid() = created_by);

-- ============================================
-- 3. GROUP MEMBERS
-- ============================================
create table public.group_members (
  id uuid default uuid_generate_v4() primary key,
  group_id uuid references public.groups(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  role text default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz default now() not null,
  unique(group_id, user_id)
);

alter table public.group_members enable row level security;

create policy "Members can view group members"
  on public.group_members for select using (
    exists (
      select 1 from public.group_members gm
      where gm.group_id = group_members.group_id
      and gm.user_id = auth.uid()
    )
  );

create policy "Authenticated users can join groups"
  on public.group_members for insert with check (auth.uid() = user_id);

create policy "Members can leave groups"
  on public.group_members for delete using (auth.uid() = user_id);

-- ============================================
-- 4. EXPENSES
-- ============================================
create table public.expenses (
  id uuid default uuid_generate_v4() primary key,
  group_id uuid references public.groups(id) on delete cascade not null,
  paid_by uuid references public.profiles(id) on delete set null not null,
  description text not null,
  total_amount numeric(10,2) not null check (total_amount > 0),
  receipt_url text,
  store_name text,
  split_type text default 'equal' check (split_type in ('equal', 'exact', 'percentage', 'items')),
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

alter table public.expenses enable row level security;

create policy "Group members can view expenses"
  on public.expenses for select using (
    exists (
      select 1 from public.group_members
      where group_members.group_id = expenses.group_id
      and group_members.user_id = auth.uid()
    )
  );

create policy "Group members can create expenses"
  on public.expenses for insert with check (
    exists (
      select 1 from public.group_members
      where group_members.group_id = expenses.group_id
      and group_members.user_id = auth.uid()
    )
  );

create policy "Expense creator can update"
  on public.expenses for update using (auth.uid() = paid_by);

create policy "Expense creator can delete"
  on public.expenses for delete using (auth.uid() = paid_by);

-- ============================================
-- 5. EXPENSE ITEMS (for receipt scanning)
-- ============================================
create table public.expense_items (
  id uuid default uuid_generate_v4() primary key,
  expense_id uuid references public.expenses(id) on delete cascade not null,
  item_name text not null,
  price numeric(10,2) not null check (price >= 0),
  quantity integer default 1
);

alter table public.expense_items enable row level security;

create policy "Viewable by group members"
  on public.expense_items for select using (
    exists (
      select 1 from public.expenses e
      join public.group_members gm on gm.group_id = e.group_id
      where e.id = expense_items.expense_id
      and gm.user_id = auth.uid()
    )
  );

create policy "Insertable by group members"
  on public.expense_items for insert with check (
    exists (
      select 1 from public.expenses e
      join public.group_members gm on gm.group_id = e.group_id
      where e.id = expense_items.expense_id
      and gm.user_id = auth.uid()
    )
  );

-- ============================================
-- 6. EXPENSE SPLITS
-- ============================================
create table public.expense_splits (
  id uuid default uuid_generate_v4() primary key,
  expense_id uuid references public.expenses(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  amount_owed numeric(10,2) not null check (amount_owed >= 0),
  unique(expense_id, user_id)
);

alter table public.expense_splits enable row level security;

create policy "Viewable by group members"
  on public.expense_splits for select using (
    exists (
      select 1 from public.expenses e
      join public.group_members gm on gm.group_id = e.group_id
      where e.id = expense_splits.expense_id
      and gm.user_id = auth.uid()
    )
  );

create policy "Insertable by group members"
  on public.expense_splits for insert with check (
    exists (
      select 1 from public.expenses e
      join public.group_members gm on gm.group_id = e.group_id
      where e.id = expense_splits.expense_id
      and gm.user_id = auth.uid()
    )
  );

-- ============================================
-- 7. SETTLEMENTS
-- ============================================
create table public.settlements (
  id uuid default uuid_generate_v4() primary key,
  group_id uuid references public.groups(id) on delete cascade not null,
  from_user uuid references public.profiles(id) on delete set null not null,
  to_user uuid references public.profiles(id) on delete set null not null,
  amount numeric(10,2) not null check (amount > 0),
  settled_at timestamptz default now() not null
);

alter table public.settlements enable row level security;

create policy "Group members can view settlements"
  on public.settlements for select using (
    exists (
      select 1 from public.group_members
      where group_members.group_id = settlements.group_id
      and group_members.user_id = auth.uid()
    )
  );

create policy "Group members can create settlements"
  on public.settlements for insert with check (
    auth.uid() = from_user
    and exists (
      select 1 from public.group_members
      where group_members.group_id = settlements.group_id
      and group_members.user_id = auth.uid()
    )
  );

-- ============================================
-- 8. STORAGE BUCKET for receipts
-- ============================================
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', true)
on conflict (id) do nothing;

create policy "Authenticated users can upload receipts"
  on storage.objects for insert
  with check (bucket_id = 'receipts' and auth.role() = 'authenticated');

create policy "Anyone can view receipts"
  on storage.objects for select
  using (bucket_id = 'receipts');
