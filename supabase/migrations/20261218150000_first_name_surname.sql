-- First name and surname (docs/PRD.md, R26; docs/ADR.md, ADR-016), 2026-12-18.
-- public.people stores a first name and a surname. full_name stays as a
-- generated column, so every page and email that reads it keeps working and
-- there is one source of truth. Existing people are split once: the last
-- word becomes the surname, the rest the first name; a one-word name becomes
-- the first name with an empty surname. Admins correct wrong splits.
-- The functions that write a name take the two parts instead of one.

-- Stop with a clear message, before any change, if a current name cannot
-- be split within the new limits (blank, or a part over 100 characters).
do $$
declare
  bad integer;
begin
  select count(*) into bad
  from (
    select trim(regexp_replace(full_name, '[[:space:]]+', ' ', 'g')) as name
    from public.people
  ) as n
  where length(n.name) = 0
    or length(regexp_replace(n.name, ' [^ ]+$', '')) > 100
    or length(regexp_replace(n.name, '^.* ', '')) > 100;
  if bad > 0 then
    raise exception 'name split: % people have a blank name or a part over 100 characters; fix them first', bad;
  end if;
end;
$$;

alter table public.people
  add column first_name text,
  add column surname text;

update public.people as p
set
  first_name = case
    when n.name ~ ' ' then regexp_replace(n.name, ' [^ ]+$', '')
    else n.name
  end,
  surname = case
    when n.name ~ ' ' then regexp_replace(n.name, '^.* ', '')
    else ''
  end
from (
  select id, trim(regexp_replace(full_name, '[[:space:]]+', ' ', 'g')) as name
  from public.people
) as n
where n.id = p.id;

alter table public.people
  alter column first_name set not null,
  alter column surname set not null,
  add constraint people_first_name_check
    check (length(trim(first_name)) between 1 and 100),
  add constraint people_surname_check
    check (length(trim(surname)) <= 100),
  drop column full_name,
  add column full_name text generated always as (
    trim(first_name || ' ' || surname)
  ) stored;

-- New names need both parts. Old one-word names stay as they are until an
-- admin or the member corrects them.
create function public.valid_person_name(p_first_name text, p_surname text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_first_name is not null
    and p_surname is not null
    and length(trim(p_first_name)) between 1 and 100
    and length(trim(p_surname)) between 1 and 100;
$$;

revoke all on function public.valid_person_name(text, text) from public, anon;
grant execute on function public.valid_person_name(text, text) to authenticated, service_role;

-- The apply form (R1), as in the apply form update, with the two name parts.
drop function public.submit_application(
  text, text, text, boolean, text, text, text, text[], text, text, text, text, text
);

create function public.submit_application(
  p_first_name text,
  p_surname text,
  p_email text,
  p_whatsapp text,
  p_best_alumnus boolean,
  p_connection_note text,
  p_linkedin_url text,
  p_private_area_url text,
  p_local_group_names text[],
  p_comments text,
  p_consent_statement text,
  p_consent_version text,
  p_received_subject text,
  p_received_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_person uuid;
  new_person uuid;
  group_ids uuid[];
  group_count integer;
begin
  if p_email is null or p_email <> lower(p_email) or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    raise exception 'invalid email';
  end if;

  if p_whatsapp is null or p_whatsapp !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'invalid whatsapp';
  end if;

  if p_linkedin_url is not null
    and p_linkedin_url !~ '^https://(www\.)?linkedin\.com/in/[^[:space:]/]+/?$' then
    raise exception 'invalid linkedin';
  end if;

  if p_private_area_url is not null
    and p_private_area_url !~ '^https?://[^[:space:]]+$' then
    raise exception 'invalid private area url';
  end if;

  if not public.valid_person_name(p_first_name, p_surname) then
    raise exception 'invalid name';
  end if;

  if p_comments is not null and length(p_comments) > 2000 then
    raise exception 'comments too long';
  end if;

  if p_consent_statement is null or length(trim(p_consent_statement)) = 0
    or p_consent_version is null or length(trim(p_consent_version)) = 0 then
    raise exception 'consent required';
  end if;

  if p_received_subject is null or length(trim(p_received_subject)) = 0
    or p_received_body is null or length(trim(p_received_body)) = 0 then
    raise exception 'missing received email';
  end if;

  group_ids := public.resolve_local_groups(p_local_group_names);
  group_count := coalesce(array_length(group_ids, 1), 0);

  if p_best_alumnus and group_count < 1 then
    raise exception 'local groups required';
  end if;

  if not p_best_alumnus and (
    p_connection_note is null or length(trim(p_connection_note)) = 0
  ) then
    raise exception 'connection note required';
  end if;

  select person_id into existing_person
  from public.emails
  where address = p_email;

  if existing_person is not null then
    return public.submit_application_known(existing_person);
  end if;

  if p_email like '%@bestalumni.net' then
    raise exception 'ban address cannot start an application';
  end if;

  insert into public.people (
    first_name,
    surname,
    whatsapp_number,
    linkedin_url,
    private_area_url,
    best_alumnus,
    connection_note,
    comments
  ) values (
    trim(p_first_name),
    trim(p_surname),
    p_whatsapp,
    p_linkedin_url,
    p_private_area_url,
    p_best_alumnus,
    nullif(trim(coalesce(p_connection_note, '')), ''),
    nullif(trim(coalesce(p_comments, '')), '')
  )
  returning id into new_person;

  insert into public.emails (person_id, address, kind, is_primary)
  values (new_person, p_email, 'personal', true);

  insert into public.applications (person_id, applied_at, status)
  values (new_person, now(), 'applied');

  insert into public.consents (person_id, statement, text_version, agreed_at)
  values (new_person, p_consent_statement, p_consent_version, now());

  if group_count > 0 then
    insert into public.person_local_groups (person_id, local_group_id)
    select new_person, gid
    from unnest(group_ids) as gid
    on conflict do nothing;
  end if;

  insert into public.outbox (person_id, to_address, template, subject, body)
  values (new_person, p_email, 'application_received', p_received_subject, p_received_body);

  return jsonb_build_object(
    'outcome', 'created',
    'person_id', new_person,
    'first_name', trim(p_first_name)
  );
exception
  when unique_violation then
    select person_id into existing_person
    from public.emails
    where address = p_email;

    if existing_person is null then
      raise;
    end if;

    return public.submit_application_known(existing_person);
end;
$$;

revoke all on function public.submit_application(
  text, text, text, text, boolean, text, text, text, text[], text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.submit_application(
  text, text, text, text, boolean, text, text, text, text[], text, text, text, text, text
) to service_role;

-- A known applicant is greeted by first name.
create or replace function public.submit_application_known(p_person_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'outcome', 'known',
    'person_id', p_person_id,
    'first_name', (
      select first_name
      from public.people
      where id = p_person_id
    ),
    'application_status', (
      select status
      from public.applications
      where person_id = p_person_id
    ),
    'membership_status', (
      select status
      from public.memberships
      where person_id = p_person_id
      order by started_at desc
      limit 1
    ),
    'membership_end', (
      select ends_at
      from public.memberships
      where person_id = p_person_id
      order by started_at desc
      limit 1
    )
  );
$$;

-- Add member (R6), as in M3, with the two name parts.
drop function public.admin_add_member(
  text, text, boolean, text, timestamptz, text, text, text
);

create function public.admin_add_member(
  p_first_name text,
  p_surname text,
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

  if not public.valid_person_name(p_first_name, p_surname) then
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
    first_name,
    surname,
    best_alumnus,
    connection_note
  ) values (
    nextval('public.member_number_seq'),
    trim(p_first_name),
    trim(p_surname),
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
  text, text, text, boolean, text, timestamptz, text, text, text
) from public, anon;

grant execute on function public.admin_add_member(
  text, text, text, boolean, text, timestamptz, text, text, text
) to authenticated;


-- The profile (R10), as in the apply form update, with the two name parts.
drop function public.member_update_profile(text, text, text[]);

create function public.member_update_profile(
  p_first_name text,
  p_surname text,
  p_whatsapp text,
  p_local_group_names text[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  group_ids uuid[];
  alumnus boolean;
begin
  if not public.valid_person_name(p_first_name, p_surname) then
    raise exception 'invalid name';
  end if;

  if p_whatsapp is null or p_whatsapp !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'invalid whatsapp';
  end if;

  select best_alumnus into alumnus from public.people where id = me;

  group_ids := public.resolve_local_groups(p_local_group_names);

  if alumnus and cardinality(group_ids) = 0 then
    raise exception 'local groups required';
  end if;

  update public.people
  set
    first_name = trim(p_first_name),
    surname = trim(p_surname),
    whatsapp_number = p_whatsapp
  where id = me;

  delete from public.person_local_groups
  where person_id = me and local_group_id <> all (group_ids);

  insert into public.person_local_groups (person_id, local_group_id)
  select me, gid from unnest(group_ids) as gid
  on conflict do nothing;
end;
$$;

revoke all on function public.member_update_profile(text, text, text, text[]) from public, anon;

grant execute on function public.member_update_profile(text, text, text, text[]) to authenticated;

-- The import (R23), as in M6, with the two name parts as read from the list.
-- A row with only one of the two keeps the other empty.
drop function public.import_member(
  integer, text, text, jsonb, text, timestamptz, timestamptz, text
);

create function public.import_member(
  p_member_number integer,
  p_first_name text,
  p_surname text,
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
    first_name,
    surname,
    whatsapp_number,
    best_alumnus
  ) values (
    p_member_number,
    trim(p_first_name),
    trim(coalesce(p_surname, '')),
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
  integer, text, text, text, jsonb, text, timestamptz, timestamptz, text
) from public, anon, authenticated;

grant execute on function public.import_member(
  integer, text, text, text, jsonb, text, timestamptz, timestamptz, text
) to service_role;

-- Account deletion (R13), as before, naming the person Deleted member.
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
  delete from public.person_local_groups where person_id = me;
  delete from public.consents where person_id = me;
  delete from public.list_subscriptions where person_id = me;
  delete from public.whatsapp where person_id = me;

  update public.people
  set
    first_name = 'Deleted',
    surname = 'member',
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
