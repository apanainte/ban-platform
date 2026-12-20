-- Limits on the application form (docs/PRD.md, R47; docs/ADR.md, ADR-029),
-- 2026-12-20, from the security review.
-- Each sent form is counted here before it is saved: at most 5 an hour from
-- one connection, 50 an hour in all and 150 a day in all, so a script cannot use the form to
-- send many emails from the BAN mailbox. A row holds only the sha-256 hash
-- of the connection address and the time, and is deleted after a day. The
-- table has no policies: only this function and the secret key reach it.

create table public.apply_form_tries (
  id uuid primary key default gen_random_uuid(),
  client_hash text not null check (client_hash ~ '^[0-9a-f]{64}$'),
  tried_at timestamptz not null default now()
);

create index apply_form_tries_tried_at_idx on public.apply_form_tries (tried_at);
create index apply_form_tries_client_idx on public.apply_form_tries (client_hash, tried_at);

alter table public.apply_form_tries enable row level security;

revoke all on table public.apply_form_tries from public, anon, authenticated;
grant select, insert, delete on table public.apply_form_tries to service_role;

-- Returns true and counts the try, or false when a limit is reached. One
-- lock for the whole table, so forms sent at the same moment cannot pass a
-- limit together.
create function public.reserve_apply_try(p_client_hash text, p_at timestamptz)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_client_hash is null or p_client_hash !~ '^[0-9a-f]{64}$' or p_at is null then
    raise exception 'invalid try';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.apply_form_tries'));

  delete from public.apply_form_tries where tried_at <= p_at - interval '1 day';

  if (
    select count(*)
    from public.apply_form_tries
    where client_hash = p_client_hash and tried_at > p_at - interval '1 hour'
  ) >= 5 then
    return false;
  end if;

  if (
    select count(*)
    from public.apply_form_tries
    where tried_at > p_at - interval '1 hour'
  ) >= 50 then
    return false;
  end if;

  if (
    select count(*)
    from public.apply_form_tries
    where tried_at > p_at - interval '1 day'
  ) >= 150 then
    return false;
  end if;

  insert into public.apply_form_tries (client_hash, tried_at)
  values (p_client_hash, p_at);

  return true;
end;
$$;

revoke all on function public.reserve_apply_try(text, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_apply_try(text, timestamptz) to service_role;
