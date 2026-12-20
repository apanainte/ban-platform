-- R43: while Stripe retries a failed yearly renewal, the member sees a
-- notice and a link to update the card instead of Renew. No new status.
--
-- One row per failed renewal invoice, plus one row with an empty invoice
-- id when a subscription has ended. A row is never deleted when the
-- retries end: it is marked stopped, so a failure event that Stripe
-- delivers late cannot bring the notice back. The rows go with the person
-- (account deletion, R13).

create table public.renewal_retries (
  person_id uuid not null references public.people (id) on delete cascade,
  subscription_id text not null,
  invoice_id text not null default '',
  failed_at timestamptz,
  stopped_at timestamptz,
  primary key (person_id, subscription_id, invoice_id)
);

alter table public.renewal_retries enable row level security;

revoke all on table public.renewal_retries from public, anon, authenticated;
grant select on table public.renewal_retries to authenticated;
grant select, insert, update, delete on table public.renewal_retries to service_role;

create policy renewal_retries_select on public.renewal_retries
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

-- Marks retries as stopped. With an invoice id, that invoice is done (paid,
-- or the last try failed). Without one, the whole subscription has ended.
-- A marker row is written even when nothing failed before, so a failure
-- event that arrives after it changes nothing.
create function public.stop_renewal_retry(
  p_person_id uuid,
  p_subscription_id text,
  p_invoice_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_person_id is null then
    return;
  end if;

  perform 1 from public.people where id = p_person_id;
  if not found then
    return;
  end if;

  if p_subscription_id is null then
    -- An invoice that names no subscription: stop whatever failed for it.
    update public.renewal_retries
    set stopped_at = coalesce(stopped_at, now())
    where person_id = p_person_id
      and invoice_id = coalesce(p_invoice_id, '')
      and invoice_id <> '';
    return;
  end if;

  if p_invoice_id is null then
    update public.renewal_retries
    set stopped_at = coalesce(stopped_at, now())
    where person_id = p_person_id
      and subscription_id = p_subscription_id;
  end if;

  insert into public.renewal_retries (person_id, subscription_id, invoice_id, stopped_at)
  values (p_person_id, p_subscription_id, coalesce(p_invoice_id, ''), now())
  on conflict (person_id, subscription_id, invoice_id) do update
    set stopped_at = coalesce(public.renewal_retries.stopped_at, excluded.stopped_at);
end;
$$;

revoke all on function public.stop_renewal_retry(uuid, text, text) from public, anon, authenticated;
grant execute on function public.stop_renewal_retry(uuid, text, text) to service_role;

-- Applies one invoice.payment_failed event of a yearly renewal, once: the
-- event id goes into stripe_events like every other Stripe event. While
-- Stripe will retry, the invoice is marked as retrying; on the last try it
-- is marked stopped. A failure for an invoice that is paid or stopped, for
-- a subscription that has ended or for one that is not the current one
-- changes nothing.
create function public.apply_renewal_payment_failed(
  p_event_id text,
  p_person_id uuid,
  p_subscription_id text,
  p_invoice_id text,
  p_failed_at timestamptz,
  p_retrying boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_subscription text;
begin
  if p_event_id is null or length(trim(p_event_id)) = 0 then
    raise exception 'event id required';
  end if;

  insert into public.stripe_events (id)
  values (p_event_id)
  on conflict (id) do nothing;

  if not found then
    return jsonb_build_object('duplicate', true);
  end if;

  if p_person_id is null
    or p_subscription_id is null
    or p_invoice_id is null
    or length(trim(p_invoice_id)) = 0
    or p_failed_at is null
    or p_retrying is null
  then
    return jsonb_build_object('duplicate', false);
  end if;

  perform 1 from public.people where id = p_person_id;
  if not found then
    return jsonb_build_object('duplicate', false);
  end if;

  if not p_retrying then
    perform public.stop_renewal_retry(p_person_id, p_subscription_id, p_invoice_id);
    return jsonb_build_object('duplicate', false);
  end if;

  perform 1 from public.payments where stripe_invoice_id = p_invoice_id;
  if found then
    return jsonb_build_object('duplicate', false);
  end if;

  perform 1
  from public.renewal_retries
  where person_id = p_person_id
    and subscription_id = p_subscription_id
    and invoice_id = ''
    and stopped_at is not null;
  if found then
    return jsonb_build_object('duplicate', false);
  end if;

  select m.stripe_subscription_id into current_subscription
  from public.memberships as m
  where m.person_id = p_person_id
  order by m.started_at desc, m.id desc
  limit 1;

  if current_subscription is distinct from p_subscription_id then
    return jsonb_build_object('duplicate', false);
  end if;

  insert into public.renewal_retries (person_id, subscription_id, invoice_id, failed_at)
  values (p_person_id, p_subscription_id, p_invoice_id, p_failed_at)
  on conflict (person_id, subscription_id, invoice_id) do update
    set failed_at = greatest(public.renewal_retries.failed_at, excluded.failed_at)
    where public.renewal_retries.stopped_at is null;

  return jsonb_build_object('duplicate', false);
end;
$$;

revoke all on function public.apply_renewal_payment_failed(text, uuid, text, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.apply_renewal_payment_failed(text, uuid, text, text, timestamptz, boolean)
  to service_role;

-- The data download (R13) also lists failed renewal payments, as in the
-- add-email migration otherwise.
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
    'renewal_payment_failures', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'subscription', r.subscription_id,
          'invoice', nullif(r.invoice_id, ''),
          'failed_at', r.failed_at,
          'stopped_at', r.stopped_at
        )
        order by r.failed_at nulls last
      )
      from public.renewal_retries as r
      where r.person_id = me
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

-- Account deletion (R13), as in the add-email migration, also removing
-- the failed renewal payments.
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
  delete from public.renewal_retries where person_id = me;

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
