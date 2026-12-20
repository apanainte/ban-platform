-- R43: while Stripe retries a failed yearly renewal, the member sees a
-- notice and a link to update the card instead of Renew. One row per person
-- while the retries last; it goes when the renewal is paid, when Stripe
-- stops retrying or when the subscription ends. No new status.

create table public.renewal_retries (
  person_id uuid primary key references public.people (id) on delete cascade,
  subscription_id text not null,
  invoice_id text not null,
  failed_at timestamptz not null
);

alter table public.renewal_retries enable row level security;

revoke all on table public.renewal_retries from public, anon, authenticated;
grant select on table public.renewal_retries to authenticated;
grant select, insert, update, delete on table public.renewal_retries to service_role;

create policy renewal_retries_select on public.renewal_retries
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

-- Applies one invoice.payment_failed event of a yearly renewal, once: the
-- event id goes into stripe_events like every other Stripe event. When
-- Stripe will retry, the row is written; when it will not, the row goes.
-- A failure for an invoice that is already paid, or for a subscription that
-- is not the current one, changes nothing, so an event that arrives late
-- cannot bring the notice back.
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
    delete from public.renewal_retries where person_id = p_person_id;
    return jsonb_build_object('duplicate', false);
  end if;

  perform 1 from public.payments where stripe_invoice_id = p_invoice_id;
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
  on conflict (person_id) do update
    set subscription_id = excluded.subscription_id,
        invoice_id = excluded.invoice_id,
        failed_at = excluded.failed_at
    where public.renewal_retries.failed_at <= excluded.failed_at;

  return jsonb_build_object('duplicate', false);
end;
$$;

revoke all on function public.apply_renewal_payment_failed(text, uuid, text, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.apply_renewal_payment_failed(text, uuid, text, text, timestamptz, boolean)
  to service_role;
