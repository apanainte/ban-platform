-- Add an email (docs/PRD.md, R33; docs/ADR.md, ADR-018), 2026-12-18.
-- A member asks to add an address in My Account. The address waits here,
-- not in public.emails, so it cannot sign in. A one-use link, valid for 24
-- hours, goes to it; opening the link moves the address to public.emails
-- and deletes the row. Rows past their 24 hours are deleted at the next
-- request or confirmation. Only a hash of the token is stored. The table
-- has no policies: only these functions and the secret key reach it.

create table public.email_confirmations (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  address text not null check (address = lower(address)),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index email_confirmations_person_id_idx on public.email_confirmations (person_id);

alter table public.email_confirmations enable row level security;

-- Called with the member session. Returns created, taken or too_many. The
-- page shows the same answer for created and taken, so it never says
-- whether an address belongs to someone else.
create function public.member_request_email(p_address text, p_token_hash text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
begin
  if p_address is null or p_address <> lower(trim(p_address))
    or p_address !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    raise exception 'invalid email';
  end if;

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid token';
  end if;

  delete from public.email_confirmations where expires_at < now();

  if (
    select count(*)
    from public.email_confirmations
    where person_id = me and created_at > now() - interval '1 day'
  ) >= 5 then
    return 'too_many';
  end if;

  if exists (select 1 from public.emails where address = p_address) then
    return 'taken';
  end if;

  insert into public.email_confirmations (person_id, address, token_hash, expires_at)
  values (me, p_address, p_token_hash, now() + interval '24 hours');

  return 'created';
end;
$$;

revoke all on function public.member_request_email(text, text) from public, anon;
grant execute on function public.member_request_email(text, text) to authenticated;

-- Called with the secret key when the link is opened. Returns added or
-- invalid: an unknown, used or expired token (used rows are deleted), a
-- person who is no longer an active member, or an address someone added in
-- the meantime.
create function public.confirm_email(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  pending public.email_confirmations%rowtype;
begin
  delete from public.email_confirmations where expires_at < now();

  delete from public.email_confirmations
  where token_hash = p_token_hash
  returning * into pending;

  if not found then
    return 'invalid';
  end if;

  if not public.person_is_active(pending.person_id, now()) then
    return 'invalid';
  end if;

  if exists (select 1 from public.emails where address = pending.address) then
    return 'invalid';
  end if;

  insert into public.emails (person_id, address, kind, is_primary)
  values (
    pending.person_id,
    pending.address,
    case when pending.address like '%@bestalumni.net' then 'ban' else 'personal' end,
    false
  );

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (pending.person_id, 'add_email', pending.person_id, null);

  return 'added';
end;
$$;

revoke all on function public.confirm_email(text) from public, anon, authenticated;
grant execute on function public.confirm_email(text) to service_role;

-- Account deletion (R13), as in the location and birthday migration, also
-- removing addresses that wait for their link.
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
  delete from public.email_confirmations where person_id = me;
  delete from public.person_local_groups where person_id = me;
  delete from public.consents where person_id = me;
  delete from public.list_subscriptions where person_id = me;
  delete from public.whatsapp where person_id = me;

  update public.people
  set
    first_name = 'Deleted',
    surname = 'member',
    location_city = null,
    location_country = null,
    birth_day = null,
    birth_month = null,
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

-- My data (R13), as in the M4 migration, also listing addresses that wait
-- for their link.
create or replace function public.member_export_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  addresses text[];
begin
  select coalesce(array_agg(address), '{}') into addresses
  from public.emails
  where person_id = me;

  return jsonb_build_object(
    'exported_at', now(),
    'person', (
      select to_jsonb(p) - 'user_id'
      from public.people as p
      where p.id = me
    ),
    'emails', coalesce((
      select jsonb_agg(
        jsonb_build_object('address', e.address, 'kind', e.kind, 'is_primary', e.is_primary)
        order by e.address
      )
      from public.emails as e
      where e.person_id = me
    ), '[]'::jsonb),
    'emails_waiting_for_link', coalesce((
      select jsonb_agg(
        jsonb_build_object('address', c.address, 'asked_at', c.created_at, 'expires_at', c.expires_at)
        order by c.created_at
      )
      from public.email_confirmations as c
      where c.person_id = me
    ), '[]'::jsonb),
    'local_groups', coalesce((
      select jsonb_agg(g.name order by g.name)
      from public.person_local_groups as pg
      join public.local_groups as g on g.id = pg.local_group_id
      where pg.person_id = me
    ), '[]'::jsonb),
    'application', (
      select jsonb_build_object(
        'applied_at', a.applied_at,
        'status', a.status,
        'reviewed_at', a.reviewed_at
      )
      from public.applications as a
      where a.person_id = me
    ),
    'memberships', coalesce((
      select jsonb_agg(to_jsonb(m) - 'id' - 'person_id' order by m.started_at)
      from public.memberships as m
      where m.person_id = me
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(pay) - 'id' - 'person_id' - 'membership_id' order by pay.paid_on)
      from public.payments as pay
      where pay.person_id = me
    ), '[]'::jsonb),
    'consents', coalesce((
      select jsonb_agg(to_jsonb(c) - 'id' - 'person_id' order by c.agreed_at)
      from public.consents as c
      where c.person_id = me
    ), '[]'::jsonb),
    'mailing_lists', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'list', l.name,
          'group_address', l.group_address,
          'wants_it', s.wants_it,
          'wanted_at', s.wanted_at,
          'in_group', s.in_group,
          'in_group_at', s.in_group_at
        )
        order by l.name
      )
      from public.list_subscriptions as s
      join public.mailing_lists as l on l.id = s.mailing_list_id
      where s.person_id = me
    ), '[]'::jsonb),
    'whatsapp', (
      select jsonb_build_object(
        'invite_opened_at', w.invite_opened_at,
        'in_community_at', w.in_community_at
      )
      from public.whatsapp as w
      where w.person_id = me
    ),
    'emails_written_to_you', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'to', o.to_address,
          'template', o.template,
          'subject', o.subject,
          'body', o.body,
          'created_at', o.created_at
        )
        order by o.created_at
      )
      from public.outbox as o
      where o.person_id = me or o.to_address = any (addresses)
    ), '[]'::jsonb)
  );
end;
$$;
