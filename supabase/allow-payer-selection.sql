-- FlatSplit: let any group member record an expense paid by another member.
--
-- Needed for the "Paid by" choice in Add expense. setup.sql only allows
-- paid_by = auth.uid(), so without this migration the database refuses an
-- expense recorded on someone else's behalf and the app shows an error.
--
-- Review, then run once in the Supabase SQL editor. Safe to re-run.

drop policy if exists "Members can create expenses" on public.expenses;

create policy "Members can create expenses"
  on public.expenses for insert
  with check (
    group_id in (select public.get_my_group_ids())
    and paid_by in (
      select user_id from public.group_members
      where group_id = expenses.group_id
    )
  );
