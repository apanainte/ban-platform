-- R44: an admin records a payment in cash, or waives the fee for a year
-- (a payment of zero, marked waived by the board). Both need an end date
-- and a note, like any payment recorded by hand (R6), and take no bank
-- reference. The methods become stripe, bank_transfer, cash, waived and
-- manual.

alter table public.payments drop constraint payments_method_check;

alter table public.payments
  add constraint payments_method_check
  check (method in ('stripe', 'bank_transfer', 'cash', 'waived', 'manual'));

alter table public.payments drop constraint payments_method_fields_check;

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
      method = 'cash'
      and bank_reference is null
      and stripe_payment_intent_id is null
      and stripe_invoice_id is null
    )
    or (
      method = 'waived'
      and amount = 0
      and bank_reference is null
      and stripe_payment_intent_id is null
      and stripe_invoice_id is null
    )
    or (
      method = 'manual'
      and stripe_payment_intent_id is null
      and stripe_invoice_id is null
    )
  );

-- The same function as in the M3 migration, with the two new methods.
create or replace function public.admin_record_payment(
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

  if p_method not in ('bank_transfer', 'cash', 'waived', 'manual') then
    raise exception 'invalid method';
  end if;

  if p_amount is null or p_amount < 0 then
    raise exception 'invalid amount';
  end if;

  -- R44: a waived year is a payment of zero, marked waived by the board.
  if p_method = 'waived' and p_amount <> 0 then
    raise exception 'waived amount must be 0';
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

  -- Cash and waived payments take no bank reference (R44).
  if p_method in ('cash', 'waived') then
    reference := null;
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
