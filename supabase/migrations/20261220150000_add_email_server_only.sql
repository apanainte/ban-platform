-- Add an email: only the server may ask (docs/PRD.md, R33; docs/ADR.md,
-- ADR-018), 2026-12-20, from the security review.
-- Until now an active member could call member_request_email straight from
-- the browser with a token hash of their own choosing, then open the add
-- email page with that token and add an address they never received a link
-- at. The answer, created or taken, also told them whether an address
-- belongs to someone in BAN. The function now takes the person and is for
-- the service role only: the server makes the token, checks the session and
-- answers the same for created and taken.

drop function public.member_request_email(text, text);

create function public.member_request_email(
  p_person_id uuid,
  p_address text,
  p_token_hash text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_person_id is null or not public.person_is_active(p_person_id, now()) then
    raise exception 'not an active member';
  end if;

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
    where person_id = p_person_id and created_at > now() - interval '1 day'
  ) >= 5 then
    return 'too_many';
  end if;

  if exists (select 1 from public.emails where address = p_address) then
    return 'taken';
  end if;

  insert into public.email_confirmations (person_id, address, token_hash, expires_at)
  values (p_person_id, p_address, p_token_hash, now() + interval '24 hours');

  return 'created';
end;
$$;

revoke all on function public.member_request_email(uuid, text, text) from public, anon, authenticated;
grant execute on function public.member_request_email(uuid, text, text) to service_role;
