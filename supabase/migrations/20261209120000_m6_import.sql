-- M6 part 2. One person from the members list, all or nothing.
-- service_role only, like apply_stripe_event. The import writes nothing
-- to the outbox, to list_subscriptions or to whatsapp.

create function public.import_member(
  p_member_number integer,
  p_full_name text,
  p_whatsapp_number text,
  p_emails jsonb,
  p_status text,
  p_started_at timestamptz,
  p_ends_at timestamptz,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_person uuid;
begin
  -- p_emails is an array of objects with address, kind and is_primary.
  -- An address already stored wins over a member number already stored:
  -- running the import again skips the row and changes nothing.
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_emails, '[]'::jsonb)) as given(email)
    join public.emails as existing
      on lower(existing.address) = lower(email->>'address')
  ) then
    return 'already_there';
  end if;

  if exists (
    select 1
    from public.people
    where member_number = p_member_number
  ) then
    return 'number_taken';
  end if;

  insert into public.people (
    member_number,
    full_name,
    whatsapp_number,
    best_alumnus
  ) values (
    p_member_number,
    p_full_name,
    p_whatsapp_number,
    true
  )
  returning id into new_person;

  insert into public.emails (person_id, address, kind, is_primary)
  select
    new_person,
    lower(email->>'address'),
    email->>'kind',
    coalesce((email->>'is_primary')::boolean, false)
  from jsonb_array_elements(coalesce(p_emails, '[]'::jsonb)) as given(email);

  insert into public.memberships (
    person_id,
    status,
    started_at,
    ends_at,
    source,
    note
  ) values (
    new_person,
    p_status,
    p_started_at,
    p_ends_at,
    'import',
    p_note
  );

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (null, 'import', new_person, null);

  -- Account deletion clears a member number. The sequence stays at the
  -- higher of the numbers still stored and its current value, so the
  -- next number does not move backwards.
  perform setval(
    'public.member_number_seq',
    greatest(
      (select max(member_number) from public.people),
      (select last_value from public.member_number_seq)
    )
  );

  return 'created';
end;
$$;

revoke all on function public.import_member(
  integer, text, text, jsonb, text, timestamptz, timestamptz, text
) from public, anon, authenticated;

grant execute on function public.import_member(
  integer, text, text, jsonb, text, timestamptz, timestamptz, text
) to service_role;
