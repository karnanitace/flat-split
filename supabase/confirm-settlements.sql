-- FlatSplit: a settlement only counts once the person being paid confirms it.
--
-- Before this, recording a payment cleared the debt straight away, so a debt could
-- be cleared without paying. Now:
--   * record_settlement() creates a 'pending' settlement. It doesn't change balances.
--   * only the recipient can confirm or reject it, through respond_to_settlement().
--   * direct inserts and updates are closed, so the API can't skip these steps.
--   * the payer can withdraw a pending settlement or dismiss a rejected one.
--
-- Settlements recorded before this file runs stay confirmed.
--
-- Needs secure-access-and-demo.sql to have been run first.
-- Run this BEFORE deploying the matching app code. Safe to re-run.

alter table public.settlements
  add column if not exists status text not null default 'confirmed'
    check (status in ('pending', 'confirmed', 'rejected')),
  add column if not exists responded_at timestamptz;

alter table public.settlements alter column status set default 'pending';

-- Same columns in the same order: the hourly reset restores this table with select *.
alter table private.demo_seed_settlements
  add column if not exists status text not null default 'confirmed',
  add column if not exists responded_at timestamptz;

-- One open payment per pair, so the same debt can't be recorded twice.
create unique index if not exists settlements_one_pending
  on public.settlements (group_id, from_user, to_user)
  where status = 'pending';

drop policy if exists "Members can create settlements" on public.settlements;

drop policy if exists "Payers can remove unconfirmed settlements" on public.settlements;
create policy "Payers can remove unconfirmed settlements"
  on public.settlements for delete to authenticated
  using (from_user = auth.uid() and status in ('pending', 'rejected'));

create or replace function public.record_settlement(p_group_id uuid, p_to_user uuid, p_amount numeric)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  initial_status text := 'pending';
begin
  if p_group_id not in (select public.get_my_group_ids()) then
    return 'not_member';
  end if;

  -- NaN compares above every number, so the upper bound rejects it too.
  if p_to_user = auth.uid()
    or p_amount is null
    or round(p_amount, 2) < 0.01
    or p_amount > 999999999.99 then
    return 'invalid';
  end if;

  if not exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_to_user
  ) then
    -- Someone who left can't open the group to confirm, so a pending payment would
    -- be stuck forever. They must at least have been part of this group's expenses.
    if not exists (
      select 1 from public.expenses e
      left join public.expense_splits s on s.expense_id = e.id
      where e.group_id = p_group_id
        and (e.paid_by = p_to_user or s.user_id = p_to_user)
    ) then
      return 'invalid';
    end if;
    initial_status := 'confirmed';
  end if;

  insert into public.settlements (group_id, from_user, to_user, amount, status)
  values (p_group_id, auth.uid(), p_to_user, round(p_amount, 2), initial_status);

  return initial_status;
exception
  when unique_violation then
    return 'duplicate';
end;
$$;

create or replace function public.respond_to_settlement(p_settlement_id uuid, p_accept boolean)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.settlements
  set status = case when p_accept then 'confirmed' else 'rejected' end,
      responded_at = now()
  where id = p_settlement_id
    and to_user = auth.uid()
    and status = 'pending';

  return found;
end;
$$;

revoke all on function public.record_settlement(uuid, uuid, numeric) from public, anon;
revoke all on function public.respond_to_settlement(uuid, boolean) from public, anon;
grant execute on function public.record_settlement(uuid, uuid, numeric) to authenticated;
grant execute on function public.respond_to_settlement(uuid, boolean) to authenticated;
