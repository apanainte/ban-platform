-- R45: the sign-in email also carries a 6-digit code. Each code check is a
-- try, counted per email row: at most 5 since the latest sign-in email and
-- within 15 minutes (ADR-028). A try is reserved before the code is checked
-- and deleted when the code was right, so the rows that stay are the wrong
-- codes. An unknown address has no row, so nothing about it is stored. The
-- rows go with the email row, like the link sends of R9a.

create table public.sign_in_code_tries (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references public.emails (id) on delete cascade,
  tried_at timestamptz not null
);

create index sign_in_code_tries_email_tried_idx
  on public.sign_in_code_tries (email_id, tried_at desc);

alter table public.sign_in_code_tries enable row level security;

revoke all on table public.sign_in_code_tries from public, anon, authenticated;
grant select, insert, delete on table public.sign_in_code_tries to service_role;

-- Reserves one try, or returns null when 5 tries already count. Tries made
-- before the latest sign-in email do not count, so a new email gives a new
-- code with 5 fresh tries; sends are themselves limited to 5 an hour. The
-- email row is locked, as in reserve_sign_in_send, so requests sent at the
-- same time cannot all pass.
create function public.reserve_sign_in_code_try(p_email_id uuid, p_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  counted_from timestamptz;
  recent bigint;
  created uuid;
begin
  if p_email_id is null or p_at is null then
    return null;
  end if;

  perform 1 from public.emails where id = p_email_id for update;
  if not found then
    return null;
  end if;

  select greatest(p_at - interval '15 minutes', coalesce(max(sent_at), '-infinity'::timestamptz))
  into counted_from
  from public.sign_in_link_sends
  where email_id = p_email_id;

  select count(*) into recent
  from public.sign_in_code_tries
  where email_id = p_email_id
    and tried_at > counted_from;

  if recent >= 5 then
    return null;
  end if;

  insert into public.sign_in_code_tries (email_id, tried_at)
  values (p_email_id, p_at)
  returning id into created;

  return created;
end;
$$;

revoke all on function public.reserve_sign_in_code_try(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_sign_in_code_try(uuid, timestamptz) to service_role;
