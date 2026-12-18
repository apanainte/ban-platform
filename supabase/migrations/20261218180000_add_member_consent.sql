-- Consent on Add member (docs/PRD.md, R28), 2026-12-18.
-- An admin who adds a person by hand confirms they have the written consent
-- of that person. The consent row names the admin who recorded it; a consent
-- the person gave on the apply form has none. The audit log records it too.

alter table public.consents
  add column recorded_by uuid references public.people (id) on delete set null;

-- Add member (R6), as in the location and birthday migration, with the consent.
drop function public.admin_add_member(
  text, text, text, text, smallint, smallint, text, boolean, text, timestamptz, text, text, text
);

create function public.admin_add_member(
  p_first_name text,
  p_surname text,
  p_city text,
  p_country text,
  p_birth_day smallint,
  p_birth_month smallint,
  p_email text,
  p_best_alumnus boolean,
  p_connection_note text,
  p_ends_at timestamptz,
  p_note text,
  p_welcome_subject text,
  p_welcome_body text,
  p_consent_statement text,
  p_consent_version text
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

  if p_consent_statement is null or length(trim(p_consent_statement)) = 0
    or p_consent_version is null or length(trim(p_consent_version)) = 0 then
    raise exception 'consent required';
  end if;

  if not public.valid_person_name(p_first_name, p_surname) then
    raise exception 'invalid name';
  end if;

  if not public.valid_location_and_birthday(p_city, p_country, p_birth_day, p_birth_month) then
    raise exception 'invalid location or birthday';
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
    first_name,
    surname,
    location_city,
    location_country,
    birth_day,
    birth_month,
    best_alumnus,
    connection_note
  ) values (
    nextval('public.member_number_seq'),
    trim(p_first_name),
    trim(p_surname),
    trim(p_city),
    trim(p_country),
    p_birth_day,
    p_birth_month,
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

  insert into public.consents (person_id, statement, text_version, agreed_at, recorded_by)
  values (new_person, p_consent_statement, p_consent_version, now(), public.current_person_id());

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (public.current_person_id(), 'record_consent', new_person, p_consent_version);

  return new_person;
end;
$$;

revoke all on function public.admin_add_member(
  text, text, text, text, smallint, smallint, text, boolean, text, timestamptz, text, text, text, text, text
) from public, anon;

grant execute on function public.admin_add_member(
  text, text, text, text, smallint, smallint, text, boolean, text, timestamptz, text, text, text, text, text
) to authenticated;


