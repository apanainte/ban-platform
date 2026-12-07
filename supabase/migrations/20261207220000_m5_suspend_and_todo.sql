-- M5 part 2. Suspend and reactivate (R19), the list and WhatsApp ticks
-- (R18), and what a deleted account leaves on "to remove" (R13).
-- Every write is one admin function that records audit_log itself.

-- What a deleted account was still in. The row holds the address or the
-- number an admin needs to find the person in the group, and nothing else:
-- no link to the person. It goes when an admin ticks "removed".
create table public.pending_removals (
  id uuid primary key default gen_random_uuid(),
  -- Empty means the WhatsApp community.
  mailing_list_id uuid references public.mailing_lists (id) on delete cascade,
  contact text not null check (length(trim(contact)) > 0),
  created_at timestamptz not null default now()
);

alter table public.pending_removals enable row level security;

create policy pending_removals_select on public.pending_removals
  for select to authenticated
  using (public.is_admin());

revoke all on table public.pending_removals from anon, authenticated;
grant select on table public.pending_removals to authenticated;

-- The app cancels the Stripe renewal before it calls this (decision of
-- 2026-12-07). The end date stays, so reactivating brings it back.
-- An admin is refused: a suspended person must not keep the admin pages.
create function public.admin_suspend(p_person_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  membership public.memberships%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'reason required';
  end if;

  if exists (
    select 1 from public.roles where person_id = p_person_id and role = 'admin'
  ) then
    raise exception 'admin cannot be suspended';
  end if;

  select * into membership
  from public.memberships
  where person_id = p_person_id
  order by started_at desc, id desc
  limit 1
  for update;

  if not found then
    raise exception 'no membership';
  end if;

  if membership.status <> 'member' then
    raise exception 'not a member';
  end if;

  update public.memberships
  set
    status = 'suspended',
    note = trim(p_reason)
  where id = membership.id;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (public.current_person_id(), 'suspend', p_person_id, trim(p_reason));
end;
$$;

-- Back to member with the same end date. No Stripe subscription is made:
-- after the end date the person renews by themselves.
create function public.admin_reactivate(p_person_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  membership public.memberships%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'reason required';
  end if;

  select * into membership
  from public.memberships
  where person_id = p_person_id
  order by started_at desc, id desc
  limit 1
  for update;

  if not found then
    raise exception 'no membership';
  end if;

  if membership.status <> 'suspended' then
    raise exception 'not suspended';
  end if;

  update public.memberships
  set
    status = 'member',
    note = trim(p_reason)
  where id = membership.id;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (public.current_person_id(), 'reactivate', p_person_id, trim(p_reason));
end;
$$;

-- The tick after an admin added someone to a Google Group by hand, or
-- removed them. It records what is true in the group, so it does not look
-- at the state of the person. A tick that changes nothing writes nothing.
create function public.admin_set_in_group(
  p_person_id uuid,
  p_mailing_list_id uuid,
  p_in_group boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.current_person_id();
  list_name text;
  was_in boolean;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_in_group is null then
    raise exception 'choice required';
  end if;

  select name into list_name
  from public.mailing_lists
  where id = p_mailing_list_id;

  if list_name is null then
    raise exception 'unknown list';
  end if;

  if not exists (select 1 from public.people where id = p_person_id) then
    raise exception 'person not found';
  end if;

  select in_group into was_in
  from public.list_subscriptions
  where person_id = p_person_id
    and mailing_list_id = p_mailing_list_id
  for update;

  if not found then
    if not p_in_group then
      return;
    end if;

    insert into public.list_subscriptions (
      person_id,
      mailing_list_id,
      wants_it,
      in_group,
      in_group_at,
      ticked_by
    ) values (p_person_id, p_mailing_list_id, false, true, now(), me);
  elsif was_in = p_in_group then
    return;
  else
    update public.list_subscriptions
    set
      in_group = p_in_group,
      in_group_at = case when p_in_group then now() end,
      ticked_by = me
    where person_id = p_person_id
      and mailing_list_id = p_mailing_list_id;
  end if;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (
    me,
    case when p_in_group then 'list_added' else 'list_removed' end,
    p_person_id,
    list_name
  );
end;
$$;

-- The same tick for the WhatsApp community.
create function public.admin_set_in_community(p_person_id uuid, p_in boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.current_person_id();
  was_in boolean;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_in is null then
    raise exception 'choice required';
  end if;

  if not exists (select 1 from public.people where id = p_person_id) then
    raise exception 'person not found';
  end if;

  select in_community_at is not null into was_in
  from public.whatsapp
  where person_id = p_person_id
  for update;

  if not found then
    if not p_in then
      return;
    end if;

    insert into public.whatsapp (person_id, in_community_at, ticked_by)
    values (p_person_id, now(), me);
  elsif was_in = p_in then
    return;
  else
    update public.whatsapp
    set
      in_community_at = case when p_in then now() end,
      ticked_by = me
    where person_id = p_person_id;
  end if;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (
    me,
    case when p_in then 'whatsapp_added' else 'whatsapp_removed' end,
    p_person_id,
    null
  );
end;
$$;

-- An admin removed a deleted member from the group or the community.
-- The audit row names the list, never the address or the number.
create function public.admin_clear_pending_removal(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  removed public.pending_removals%rowtype;
  list_name text;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  delete from public.pending_removals
  where id = p_id
  returning * into removed;

  if not found then
    return;
  end if;

  if removed.mailing_list_id is not null then
    select name into list_name
    from public.mailing_lists
    where id = removed.mailing_list_id;
  end if;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (
    public.current_person_id(),
    case
      when removed.mailing_list_id is null then 'whatsapp_removed'
      else 'list_removed'
    end,
    null,
    case
      when removed.mailing_list_id is null then 'Deleted account'
      else list_name || ', deleted account'
    end
  );
end;
$$;

revoke all on function public.admin_suspend(uuid, text) from public, anon;
revoke all on function public.admin_reactivate(uuid, text) from public, anon;
revoke all on function public.admin_set_in_group(uuid, uuid, boolean) from public, anon;
revoke all on function public.admin_set_in_community(uuid, boolean) from public, anon;
revoke all on function public.admin_clear_pending_removal(uuid) from public, anon;

grant execute on function public.admin_suspend(uuid, text) to authenticated;
grant execute on function public.admin_reactivate(uuid, text) to authenticated;
grant execute on function public.admin_set_in_group(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_set_in_community(uuid, boolean) to authenticated;
grant execute on function public.admin_clear_pending_removal(uuid) to authenticated;

-- Account deletion (R13), as in M4, with one addition (decision of
-- 2026-12-07): before anything is deleted, each group the person is still
-- in leaves one pending_removals row with their primary email, and the
-- WhatsApp community leaves one with their number. Without a primary email
-- the first address by name is kept. Without a number there is nothing to
-- find them by in WhatsApp, so no row is left.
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
  where id = any (removed_users) or lower(email) = any (addresses);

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
    admin_note = null,
    user_id = null,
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
