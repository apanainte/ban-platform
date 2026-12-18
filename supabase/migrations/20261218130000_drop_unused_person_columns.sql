-- Data minimisation (docs/PRD.md, R13; docs/ADR.md, data model), 2026-12-18.
-- Two columns of public.people that no requirement uses are dropped:
-- - admin_note: no page ever wrote it, so it could only hold data nobody
--   asked for;
-- - user_id: left from M2. Since M3 a sign-in is linked to a person in
--   public.person_auth_users, and nothing reads this column any more.
-- Account deletion is redefined first, as in the apply form update, without
-- the two columns. Two indexes help that deletion.

-- Account deletion (R13), as before, without the dropped columns.
create or replace function public.member_delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  addresses text[];
  removed_users uuid[];
begin
  if exists (select 1 from public.roles where person_id = me and role = 'admin') then
    raise exception 'admin cannot delete';
  end if;

  perform 1 from public.people where id = me for update;

  select coalesce(array_agg(address), '{}') into addresses
  from public.emails
  where person_id = me;

  insert into public.pending_removals (mailing_list_id, contact)
  select s.mailing_list_id, e.address
  from public.list_subscriptions as s
  cross join lateral (
    select address
    from public.emails
    where person_id = me
    order by is_primary desc, address
    limit 1
  ) as e
  where s.person_id = me
    and s.in_group;

  insert into public.pending_removals (mailing_list_id, contact)
  select null, trim(p.whatsapp_number)
  from public.whatsapp as w
  join public.people as p on p.id = w.person_id
  where w.person_id = me
    and w.in_community_at is not null
    and length(trim(coalesce(p.whatsapp_number, ''))) > 0;

  with unlinked as (
    delete from public.person_auth_users
    where person_id = me
    returning user_id
  )
  select coalesce(array_agg(user_id), '{}') into removed_users from unlinked;

  delete from auth.users
  where id = any (removed_users)
    or lower(email) in (
      select lower(id::text || '@users.invalid')
      from public.emails
      where person_id = me
    );

  delete from public.outbox where person_id = me or to_address = any (addresses);
  delete from public.emails where person_id = me;
  delete from public.person_local_groups where person_id = me;
  delete from public.consents where person_id = me;
  delete from public.list_subscriptions where person_id = me;
  delete from public.whatsapp where person_id = me;

  update public.people
  set
    full_name = 'Deleted member',
    member_number = null,
    whatsapp_number = null,
    linkedin_url = null,
    private_area_url = null,
    connection_note = case when best_alumnus then null else 'Account deleted' end,
    comments = null,
    stripe_customer_id = null
  where id = me;

  update public.memberships
  set
    status = 'cancelled',
    stripe_customer_id = null,
    stripe_subscription_id = null,
    pending_cancel_subscription_id = null,
    note = case when source = 'manual' then 'Account deleted' else null end
  where person_id = me;

  update public.payments
  set bank_reference = case when method = 'bank_transfer' then 'Removed' else null end
  where person_id = me;

  update public.audit_log set details = null where target_person_id = me;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (me, 'account_deleted', me, null);
end;
$$;

alter table public.people
  drop column admin_note,
  drop column user_id;

-- Account deletion finds the emails and the audit rows of one person.
create index outbox_person_id_idx on public.outbox (person_id);
create index audit_log_target_person_id_idx on public.audit_log (target_person_id);
