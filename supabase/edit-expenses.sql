-- FlatSplit: let group members fix or remove an expense entered by mistake.
--
-- Before this, only the payer could delete an expense and nobody could edit one,
-- so an expense recorded on someone else's behalf couldn't be corrected at all.
-- Now:
--   * any member of the group can delete one of its expenses.
--   * any member can edit one through update_expense(), which changes the expense
--     and replaces its splits in one transaction, so balances never see half an edit.
--   * receipt items stay as they were; they are a record of the scanned receipt.
--
-- Needs secure-access-and-demo.sql to have been run first.
-- Run this BEFORE deploying the matching app code. Safe to re-run.

drop policy if exists "Payer can delete own expenses" on public.expenses;
drop policy if exists "Members can delete group expenses" on public.expenses;
create policy "Members can delete group expenses"
  on public.expenses for delete to authenticated
  using (group_id in (select public.get_my_group_ids()));

-- p_splits is a JSON array of {"user_id": uuid, "amount_owed": number}.
-- Returns 'updated', 'not_found', or 'invalid'.
create or replace function public.update_expense(
  p_expense_id   uuid,
  p_description  text,
  p_total_amount numeric,
  p_paid_by      uuid,
  p_split_type   text,
  p_splits       jsonb
)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
begin
  select e.group_id into v_group_id
  from public.expenses e
  where e.id = p_expense_id
    and e.group_id in (select public.get_my_group_ids())
  for update;

  if v_group_id is null then
    return 'not_found';
  end if;

  if coalesce(trim(p_description), '') = ''
     or p_total_amount is null or p_total_amount <= 0
     or p_split_type not in ('equal', 'exact', 'percentage', 'items')
     or jsonb_typeof(p_splits) <> 'array'
     or jsonb_array_length(p_splits) = 0 then
    return 'invalid';
  end if;

  -- The payer and everyone in the split must belong to the group.
  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = v_group_id and gm.user_id = p_paid_by
  ) then
    return 'invalid';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_splits) as s(user_id uuid, amount_owed numeric)
    where s.user_id is null
       or s.amount_owed is null
       or s.amount_owed < 0
       or not exists (
         select 1 from public.group_members gm
         where gm.group_id = v_group_id and gm.user_id = s.user_id
       )
  ) then
    return 'invalid';
  end if;

  update public.expenses
  set description  = trim(p_description),
      total_amount = p_total_amount,
      paid_by      = p_paid_by,
      split_type   = p_split_type
  where id = p_expense_id;

  delete from public.expense_splits where expense_id = p_expense_id;

  insert into public.expense_splits (expense_id, user_id, amount_owed)
  select p_expense_id, s.user_id, s.amount_owed
  from jsonb_to_recordset(p_splits) as s(user_id uuid, amount_owed numeric);

  return 'updated';
end;
$$;

revoke all on function public.update_expense(uuid, text, numeric, uuid, text, jsonb) from public, anon;
grant execute on function public.update_expense(uuid, text, numeric, uuid, text, jsonb) to authenticated;
