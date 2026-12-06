-- M3 review. The Stripe customer for a person who has not paid yet has
-- nowhere to live: the membership row does not exist until invoice.paid.
-- The first Pay click stores the customer here, so a second click can see
-- an open Checkout session or a subscription that is still starting.

alter table public.people
  add column stripe_customer_id text;

create unique index people_stripe_customer_id_key
  on public.people (stripe_customer_id)
  where stripe_customer_id is not null;

create function public.remember_stripe_customer(
  p_person_id uuid,
  p_customer_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_person_id is null
    or p_customer_id is null
    or length(trim(p_customer_id)) = 0
  then
    raise exception 'customer missing';
  end if;

  update public.people
  set stripe_customer_id = p_customer_id
  where id = p_person_id
    and stripe_customer_id is null;

  if found then
    return;
  end if;

  if not exists (
    select 1
    from public.people
    where id = p_person_id
      and stripe_customer_id = p_customer_id
  ) then
    raise exception 'customer already stored';
  end if;
end;
$$;

revoke all on function public.remember_stripe_customer(uuid, text)
  from public, anon, authenticated;
grant execute on function public.remember_stripe_customer(uuid, text)
  to service_role;
