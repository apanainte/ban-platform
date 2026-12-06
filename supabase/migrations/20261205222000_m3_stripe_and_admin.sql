-- M3 payments, the Stripe webhook, and admin add or extend.
--
-- Stripe API 2026-11-18 does not put a payment intent on the invoice.
-- A stripe payment is identified by stripe_invoice_id.
-- stripe_payment_intent_id may stay empty.
-- Bank transfers and manual payments are unchanged.

do $$
declare
  constraint_name text;
begin
  select con.conname into constraint_name
  from pg_constraint as con
  where con.conrelid = 'public.payments'::regclass
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) like '%stripe_payment_intent_id%';

  if constraint_name is null then
    raise exception 'payments method check was not found';
  end if;

  execute format('alter table public.payments drop constraint %I', constraint_name);
end $$;

alter table public.payments
  add constraint payments_method_fields_check
  check (
    (
      method = 'stripe'
      and stripe_invoice_id is not null
      and bank_reference is null
    )
    or (
      method = 'bank_transfer'
      and bank_reference is not null
      and length(trim(bank_reference)) > 0
      and stripe_payment_intent_id is null
      and stripe_invoice_id is null
    )
    or (
      method = 'manual'
      and stripe_payment_intent_id is null
      and stripe_invoice_id is null
    )
  );

-- Set when a paid subscription replaces another one for the same person.
-- Cleared after that other subscription is cancelled in Stripe.
alter table public.memberships
  add column pending_cancel_subscription_id text;

-- One transaction for the event row and every change it causes.
-- service_role only. A repeated event id changes nothing.
create function public.apply_stripe_event(
  p_event_id text,
  p_event_type text,
  p_person_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_period_end timestamptz,
  p_amount numeric,
  p_currency text,
  p_paid_on date,
  p_invoice_id text,
  p_welcome_subject text,
  p_welcome_body text,
  p_renewed_subject text,
  p_renewed_body text,
  p_ended_subject text,
  p_ended_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  membership public.memberships%rowtype;
  membership_found boolean := false;
  moved boolean := false;
  new_end timestamptz;
  old_subscription text;
  pending_subscription text;
  other_live boolean;
  cancel_ids jsonb := '[]'::jsonb;
  payment_id uuid;
  created_membership uuid;
begin
  if p_event_id is null or length(trim(p_event_id)) = 0 then
    raise exception 'event id required';
  end if;

  insert into public.stripe_events (id)
  values (p_event_id)
  on conflict (id) do nothing;

  if not found then
    if p_person_id is not null then
      select m.pending_cancel_subscription_id into pending_subscription
      from public.memberships as m
      where m.person_id = p_person_id
      order by m.started_at desc, m.id desc
      limit 1;
    end if;

    if pending_subscription is not null then
      cancel_ids := jsonb_build_array(pending_subscription);
    end if;

    return jsonb_build_object(
      'duplicate', true,
      'cancel_subscription_ids', cancel_ids
    );
  end if;

  if p_event_type = 'invoice.paid' then
    -- No person means this invoice is not one of ours. The event id is
    -- already stored, so Stripe can stop retrying it.
    if p_person_id is null then
      return jsonb_build_object(
        'duplicate', false,
        'cancel_subscription_ids', '[]'::jsonb
      );
    end if;

    if p_period_end is null
      or p_amount is null
      or p_amount < 0
      or p_currency is null
      or p_currency !~ '^[A-Z]{3}$'
      or p_paid_on is null
      or p_invoice_id is null
      or length(trim(p_invoice_id)) = 0
    then
      raise exception 'invoice is incomplete';
    end if;

    perform 1
    from public.people
    where id = p_person_id
    for update;

    if not found then
      raise exception 'person not found';
    end if;

    select * into membership
    from public.memberships
    where person_id = p_person_id
    order by started_at desc, id desc
    limit 1
    for update;

    membership_found := found;

    insert into public.payments (
      person_id,
      membership_id,
      method,
      amount,
      currency,
      paid_on,
      stripe_invoice_id
    ) values (
      p_person_id,
      case when membership_found then membership.id else null end,
      'stripe',
      p_amount,
      p_currency,
      p_paid_on,
      p_invoice_id
    )
    returning id into payment_id;

    if membership_found and membership.status in ('suspended', 'cancelled') then
      insert into public.audit_log (actor_id, action, target_person_id, details)
      values (
        null,
        'stripe_payment_ignored',
        p_person_id,
        'Stripe invoice ' || p_invoice_id
          || ' recorded. Membership status left unchanged: '
          || membership.status || '.'
      );

      return jsonb_build_object(
        'duplicate', false,
        'cancel_subscription_ids', '[]'::jsonb
      );
    end if;

    if not membership_found then
      insert into public.memberships (
        person_id,
        status,
        started_at,
        ends_at,
        source,
        stripe_customer_id,
        stripe_subscription_id
      ) values (
        p_person_id,
        'member',
        now(),
        p_period_end,
        'stripe',
        p_customer_id,
        p_subscription_id
      )
      returning id into created_membership;

      update public.payments
      set membership_id = created_membership
      where id = payment_id;

      update public.people
      set member_number = nextval('public.member_number_seq')
      where id = p_person_id
        and member_number is null;

      insert into public.outbox (person_id, to_address, template, subject, body)
      select
        p_person_id,
        address,
        'welcome',
        p_welcome_subject,
        p_welcome_body
      from public.emails
      where person_id = p_person_id
        and is_primary
      limit 1;

      if not found then
        raise exception 'no primary email';
      end if;

      return jsonb_build_object(
        'duplicate', false,
        'cancel_subscription_ids', '[]'::jsonb
      );
    end if;

    old_subscription := membership.stripe_subscription_id;
    new_end := membership.ends_at;
    if membership.ends_at is null or p_period_end > membership.ends_at then
      new_end := p_period_end;
      moved := true;
    end if;

    pending_subscription := membership.pending_cancel_subscription_id;
    if old_subscription is not null
      and p_subscription_id is not null
      and old_subscription <> p_subscription_id
    then
      pending_subscription := old_subscription;
    end if;

    update public.memberships
    set
      ends_at = new_end,
      stripe_customer_id = coalesce(stripe_customer_id, p_customer_id),
      stripe_subscription_id = coalesce(p_subscription_id, stripe_subscription_id),
      pending_cancel_subscription_id = pending_subscription
    where id = membership.id;

    if moved then
      insert into public.outbox (person_id, to_address, template, subject, body)
      select
        p_person_id,
        address,
        'renewed',
        p_renewed_subject,
        p_renewed_body
      from public.emails
      where person_id = p_person_id
        and is_primary
      limit 1;

      if not found then
        raise exception 'no primary email';
      end if;
    end if;

    if pending_subscription is not null
      and pending_subscription is distinct from p_subscription_id
    then
      cancel_ids := jsonb_build_array(pending_subscription);
    end if;

    return jsonb_build_object(
      'duplicate', false,
      'cancel_subscription_ids', cancel_ids
    );
  end if;

  if p_event_type = 'checkout.session.completed' then
    if p_person_id is null then
      return jsonb_build_object(
        'duplicate', false,
        'cancel_subscription_ids', '[]'::jsonb
      );
    end if;

    select * into membership
    from public.memberships
    where person_id = p_person_id
    order by started_at desc, id desc
    limit 1
    for update;

    if found then
      update public.memberships
      set
        stripe_customer_id = coalesce(stripe_customer_id, p_customer_id),
        stripe_subscription_id = case
          when stripe_subscription_id is null then p_subscription_id
          else stripe_subscription_id
        end
      where id = membership.id;
    end if;

    return jsonb_build_object(
      'duplicate', false,
      'cancel_subscription_ids', '[]'::jsonb
    );
  end if;

  if p_event_type = 'customer.subscription.deleted' then
    if p_person_id is null then
      return jsonb_build_object(
        'duplicate', false,
        'cancel_subscription_ids', '[]'::jsonb
      );
    end if;

    if p_subscription_id is null then
      raise exception 'subscription is incomplete';
    end if;

    select * into membership
    from public.memberships
    where person_id = p_person_id
    order by started_at desc, id desc
    limit 1;

    if found
      and membership.status = 'member'
      and not public.is_active_member(membership.status, membership.ends_at, now())
    then
      other_live := membership.stripe_subscription_id is not null
        and membership.stripe_subscription_id is distinct from p_subscription_id;

      if not other_live then
        insert into public.outbox (person_id, to_address, template, subject, body)
        select
          p_person_id,
          address,
          'membership_ended',
          p_ended_subject,
          p_ended_body
        from public.emails
        where person_id = p_person_id
          and is_primary
        limit 1;

        if not found then
          raise exception 'no primary email';
        end if;
      end if;
    end if;

    -- The subscription is gone. A later renewal must not try to cancel it.
    if found then
      update public.memberships
      set
        stripe_subscription_id = case
          when stripe_subscription_id = p_subscription_id then null
          else stripe_subscription_id
        end,
        pending_cancel_subscription_id = case
          when pending_cancel_subscription_id = p_subscription_id then null
          else pending_cancel_subscription_id
        end
      where id = membership.id;
    end if;

    return jsonb_build_object(
      'duplicate', false,
      'cancel_subscription_ids', '[]'::jsonb
    );
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'cancel_subscription_ids', '[]'::jsonb
  );
end;
$$;

revoke all on function public.apply_stripe_event(
  text, text, uuid, text, text, timestamptz, numeric, text, date, text,
  text, text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.apply_stripe_event(
  text, text, uuid, text, text, timestamptz, numeric, text, date, text,
  text, text, text, text, text, text
) to service_role;

create function public.clear_pending_subscription_cancel(
  p_person_id uuid,
  p_subscription_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.memberships
  set pending_cancel_subscription_id = null
  where person_id = p_person_id
    and pending_cancel_subscription_id = p_subscription_id;
end;
$$;

revoke all on function public.clear_pending_subscription_cancel(uuid, text)
  from public, anon, authenticated;
grant execute on function public.clear_pending_subscription_cancel(uuid, text)
  to service_role;

-- Admin writes. security definer so the role check is the gate, and so a
-- member JWT cannot gain insert on people. Each one records audit_log.
create function public.admin_set_end_date(
  p_person_id uuid,
  p_ends_at timestamptz,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  membership_id uuid;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'note required';
  end if;

  if p_ends_at is null then
    raise exception 'end date required';
  end if;

  select id into membership_id
  from public.memberships
  where person_id = p_person_id
  order by started_at desc, id desc
  limit 1;

  if membership_id is null then
    raise exception 'no membership';
  end if;

  update public.memberships
  set
    ends_at = p_ends_at,
    note = trim(p_note)
  where id = membership_id;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (
    public.current_person_id(),
    'set_end_date',
    p_person_id,
    trim(p_note)
  );
end;
$$;

revoke all on function public.admin_set_end_date(uuid, timestamptz, text)
  from public, anon;
grant execute on function public.admin_set_end_date(uuid, timestamptz, text)
  to authenticated;

create function public.admin_record_payment(
  p_person_id uuid,
  p_method text,
  p_amount numeric,
  p_currency text,
  p_paid_on date,
  p_bank_reference text,
  p_ends_at timestamptz,
  p_note text,
  p_welcome_subject text,
  p_welcome_body text,
  p_renewed_subject text,
  p_renewed_body text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  membership public.memberships%rowtype;
  membership_found boolean := false;
  reference text;
  payment_id uuid;
  created_membership uuid;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'note required';
  end if;

  if p_method not in ('bank_transfer', 'manual') then
    raise exception 'invalid method';
  end if;

  if p_amount is null or p_amount < 0 then
    raise exception 'invalid amount';
  end if;

  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid currency';
  end if;

  if p_paid_on is null or p_ends_at is null then
    raise exception 'date required';
  end if;

  reference := nullif(trim(coalesce(p_bank_reference, '')), '');
  if p_method = 'bank_transfer' and reference is null then
    raise exception 'bank reference required';
  end if;

  if not exists (select 1 from public.people where id = p_person_id) then
    raise exception 'person not found';
  end if;

  select * into membership
  from public.memberships
  where person_id = p_person_id
  order by started_at desc, id desc
  limit 1
  for update;

  membership_found := found;

  insert into public.payments (
    person_id,
    membership_id,
    method,
    amount,
    currency,
    paid_on,
    bank_reference
  ) values (
    p_person_id,
    case when membership_found then membership.id else null end,
    p_method,
    p_amount,
    p_currency,
    p_paid_on,
    reference
  )
  returning id into payment_id;

  if membership_found and membership.status in ('suspended', 'cancelled') then
    insert into public.audit_log (actor_id, action, target_person_id, details)
    values (
      public.current_person_id(),
      'record_payment',
      p_person_id,
      trim(p_note) || ' Status left unchanged: ' || membership.status || '.'
    );
    return;
  end if;

  if not membership_found then
    insert into public.memberships (
      person_id,
      status,
      started_at,
      ends_at,
      source,
      note
    ) values (
      p_person_id,
      'member',
      now(),
      p_ends_at,
      'manual',
      trim(p_note)
    )
    returning id into created_membership;

    update public.payments
    set membership_id = created_membership
    where id = payment_id;

    update public.people
    set member_number = nextval('public.member_number_seq')
    where id = p_person_id
      and member_number is null;

    insert into public.outbox (person_id, to_address, template, subject, body)
    select
      p_person_id,
      address,
      'welcome',
      p_welcome_subject,
      p_welcome_body
    from public.emails
    where person_id = p_person_id
      and is_primary
    limit 1;

    if not found then
      raise exception 'no primary email';
    end if;
  else
    if membership.ends_at is null or p_ends_at > membership.ends_at then
      update public.memberships
      set
        ends_at = p_ends_at,
        note = trim(p_note)
      where id = membership.id;

      insert into public.outbox (person_id, to_address, template, subject, body)
      select
        p_person_id,
        address,
        'renewed',
        p_renewed_subject,
        p_renewed_body
      from public.emails
      where person_id = p_person_id
        and is_primary
      limit 1;

      if not found then
        raise exception 'no primary email';
      end if;
    end if;
  end if;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (
    public.current_person_id(),
    'record_payment',
    p_person_id,
    trim(p_note)
  );
end;
$$;

revoke all on function public.admin_record_payment(
  uuid, text, numeric, text, date, text, timestamptz, text, text, text, text, text
) from public, anon;

grant execute on function public.admin_record_payment(
  uuid, text, numeric, text, date, text, timestamptz, text, text, text, text, text
) to authenticated;

create function public.admin_add_member(
  p_full_name text,
  p_email text,
  p_best_alumnus boolean,
  p_connection_note text,
  p_ends_at timestamptz,
  p_note text,
  p_welcome_subject text,
  p_welcome_body text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_person uuid;
  connection text;
  email_kind text;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'note required';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'invalid name';
  end if;

  if p_email is null
    or p_email <> lower(p_email)
    or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+$'
  then
    raise exception 'invalid email';
  end if;

  if p_ends_at is null then
    raise exception 'end date required';
  end if;

  if p_email like '%@bestalumni.net' then
    raise exception 'ban address';
  end if;

  if p_welcome_subject is null or length(trim(p_welcome_subject)) = 0
    or p_welcome_body is null or length(trim(p_welcome_body)) = 0
  then
    raise exception 'missing email';
  end if;

  if coalesce(p_best_alumnus, false) then
    connection := null;
  else
    if p_connection_note is null or length(trim(p_connection_note)) = 0 then
      raise exception 'connection note required';
    end if;
    connection := trim(p_connection_note);
  end if;

  if exists (select 1 from public.emails where address = p_email) then
    raise exception 'email already used';
  end if;

  insert into public.people (
    member_number,
    full_name,
    best_alumnus,
    connection_note
  ) values (
    nextval('public.member_number_seq'),
    trim(p_full_name),
    coalesce(p_best_alumnus, false),
    connection
  )
  returning id into new_person;

  email_kind := case
    when p_email like '%@bestalumni.net' then 'ban'
    else 'personal'
  end;

  insert into public.emails (person_id, address, kind, is_primary)
  values (new_person, p_email, email_kind, true);

  insert into public.memberships (
    person_id,
    status,
    started_at,
    ends_at,
    source,
    note
  ) values (
    new_person,
    'member',
    now(),
    p_ends_at,
    'manual',
    trim(p_note)
  );

  insert into public.outbox (person_id, to_address, template, subject, body)
  values (
    new_person,
    p_email,
    'welcome',
    p_welcome_subject,
    p_welcome_body
  );

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (
    public.current_person_id(),
    'add_member',
    new_person,
    trim(p_note)
  );

  return new_person;
end;
$$;

revoke all on function public.admin_add_member(
  text, text, boolean, text, timestamptz, text, text, text
) from public, anon;

grant execute on function public.admin_add_member(
  text, text, boolean, text, timestamptz, text, text, text
) to authenticated;
