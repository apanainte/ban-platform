-- M7. Sign-in links no longer store a real address on the Auth user.
-- Each email row that has signed in gets <emails.id>@users.invalid.
-- email_id is null only for the seed login ids, which are not Auth users.
-- A real sign-in always sets it, and the link row goes with the email.

-- Old Auth users stored a real address. They and their links go, so the
-- next sign-in creates an internal address. Seed login ids have no Auth
-- user and stay.
delete from public.person_auth_users as link
using auth.users as u
where link.user_id = u.id
  and (
    u.email is null
    or split_part(lower(u.email), '@', 2) is distinct from 'users.invalid'
  );

delete from auth.users
where email is null
  or split_part(lower(email), '@', 2) is distinct from 'users.invalid';

alter table public.person_auth_users
  add column email_id uuid references public.emails (id) on delete cascade;

create unique index person_auth_users_email_id_idx
  on public.person_auth_users (email_id)
  where email_id is not null;

-- The app deletes a link when the Auth user it points at is gone.
grant delete on table public.person_auth_users to service_role;

-- How often one email row has been sent a link. The row holds a time, not
-- the link, and it goes when the email is deleted.
create table public.sign_in_link_sends (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references public.emails (id) on delete cascade,
  sent_at timestamptz not null
);

create index sign_in_link_sends_email_sent_idx
  on public.sign_in_link_sends (email_id, sent_at desc);

alter table public.sign_in_link_sends enable row level security;

revoke all on table public.sign_in_link_sends from public, anon, authenticated;
grant select, insert, delete on table public.sign_in_link_sends to service_role;

-- One link a minute and five an hour, the same rule as signInSendAllowed.
-- The email row is locked so two requests cannot both pass.
create function public.reserve_sign_in_send(p_email_id uuid, p_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_minute bigint;
  recent_hour bigint;
  created uuid;
begin
  if p_email_id is null or p_at is null then
    return null;
  end if;

  perform 1 from public.emails where id = p_email_id for update;
  if not found then
    return null;
  end if;

  select count(*) into recent_minute
  from public.sign_in_link_sends
  where email_id = p_email_id
    and sent_at > p_at - interval '1 minute';

  if recent_minute >= 1 then
    return null;
  end if;

  select count(*) into recent_hour
  from public.sign_in_link_sends
  where email_id = p_email_id
    and sent_at > p_at - interval '1 hour';

  if recent_hour >= 5 then
    return null;
  end if;

  insert into public.sign_in_link_sends (email_id, sent_at)
  values (p_email_id, p_at)
  returning id into created;

  return created;
end;
$$;

revoke all on function public.reserve_sign_in_send(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_sign_in_send(uuid, timestamptz) to service_role;

drop function public.link_auth_user(uuid, uuid);

create function public.link_auth_user(p_person_id uuid, p_user_id uuid, p_email_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  linked_person uuid;
  linked_email uuid;
begin
  if p_person_id is null or p_user_id is null or p_email_id is null then
    raise exception 'auth user missing';
  end if;

  if not exists (select 1 from public.people where id = p_person_id) then
    raise exception 'person not found';
  end if;

  if not exists (
    select 1 from public.emails
    where id = p_email_id and person_id = p_person_id
  ) then
    raise exception 'email not found';
  end if;

  if exists (
    select 1 from public.person_auth_users
    where email_id = p_email_id and user_id <> p_user_id
  ) then
    raise exception 'email already linked';
  end if;

  insert into public.person_auth_users (user_id, person_id, email_id)
  values (p_user_id, p_person_id, p_email_id)
  on conflict (user_id) do nothing;

  select person_id, email_id into linked_person, linked_email
  from public.person_auth_users
  where user_id = p_user_id;

  if linked_person is distinct from p_person_id or linked_email is distinct from p_email_id then
    raise exception 'auth user linked to another person';
  end if;
end;
$$;

revoke all on function public.link_auth_user(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.link_auth_user(uuid, uuid, uuid) to service_role;

-- Never the last email, never the one this session signed in with.
-- Which address that is, and which Auth user to delete, come from email_id.
create or replace function public.member_remove_email(p_email_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  removed_address text;
  removed_primary boolean;
  signed_in_email_id uuid;
  removed_users uuid[];
begin
  select address, is_primary into removed_address, removed_primary
  from public.emails
  where id = p_email_id and person_id = me
  for update;

  if removed_address is null then
    raise exception 'email not found';
  end if;

  if (select count(*) from public.emails where person_id = me) < 2 then
    raise exception 'last email';
  end if;

  select email_id into signed_in_email_id
  from public.person_auth_users
  where user_id = auth.uid();

  if signed_in_email_id is null or signed_in_email_id = p_email_id then
    raise exception 'signed in with this email';
  end if;

  select coalesce(array_agg(user_id), '{}') into removed_users
  from public.person_auth_users
  where email_id = p_email_id;

  delete from public.emails where id = p_email_id;

  if removed_primary then
    update public.emails
    set is_primary = true
    where id = (
      select id
      from public.emails
      where person_id = me
      order by (id = signed_in_email_id) desc, address
      limit 1
    );
  end if;

  delete from auth.users
  where id = any (removed_users)
    or lower(email) = lower(p_email_id::text || '@users.invalid');
end;
$$;

-- Account deletion (R13), as in M5. Auth users are deleted through
-- person_auth_users and through the internal address of each email row.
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
