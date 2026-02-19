-- =============================================================
-- FlatSplit – Fix infinite recursion in RLS policies
-- Run this in Supabase SQL Editor on your EXISTING database
-- =============================================================

-- 1. Create the helper function (bypasses RLS to avoid recursion)
create or replace function public.get_my_group_ids()
returns setof uuid as $$
  select group_id from public.group_members where user_id = auth.uid();
$$ language sql security definer stable;

-- 2. Drop ALL old policies that reference group_members directly
drop policy if exists "Members can read their groups"    on public.groups;
drop policy if exists "Members can read group members"   on public.group_members;
drop policy if exists "Members can read group expenses"  on public.expenses;
drop policy if exists "Members can read expense splits"  on public.expense_splits;
drop policy if exists "Members can read expense items"   on public.expense_items;
drop policy if exists "Members can read settlements"     on public.settlements;

-- 3. Re-create them using the safe helper function
create policy "Members can read their groups"
  on public.groups for select
  using (
    id in (select public.get_my_group_ids())
    or invite_code is not null
  );

create policy "Members can read group members"
  on public.group_members for select
  using (group_id in (select public.get_my_group_ids()));

create policy "Members can read group expenses"
  on public.expenses for select
  using (group_id in (select public.get_my_group_ids()));

create policy "Members can read expense splits"
  on public.expense_splits for select
  using (
    expense_id in (
      select id from public.expenses
      where group_id in (select public.get_my_group_ids())
    )
  );

create policy "Members can read expense items"
  on public.expense_items for select
  using (
    expense_id in (
      select id from public.expenses
      where group_id in (select public.get_my_group_ids())
    )
  );

create policy "Members can read settlements"
  on public.settlements for select
  using (group_id in (select public.get_my_group_ids()));

-- Done!
