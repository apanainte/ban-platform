-- Current location and birthday (docs/PRD.md, R27), 2026-12-18.
-- A city and a country, and a birthday as a day and a month with no year.
-- Required on the apply form and on Add member. People from before, and
-- imported members, have none until they add them. Account deletion
-- clears them with the rest of the personal data.

alter table public.people
  add column location_city text,
  add column location_country text,
  add column birth_day smallint,
  add column birth_month smallint,
  add constraint people_location_check check (
    (location_city is null or length(trim(location_city)) between 1 and 100)
    and (location_country is null or length(trim(location_country)) between 1 and 100)
  ),
  -- Both parts or neither; 29 February is a valid birthday.
  add constraint people_birthday_check check (
    (birth_day is null) = (birth_month is null)
    and (
      birth_month is null
      or (
        birth_month between 1 and 12
        and birth_day between 1
          and (array[31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])[birth_month]
      )
    )
  );

-- The check for new input: all four present and valid.
create function public.valid_location_and_birthday(
  p_city text,
  p_country text,
  p_birth_day smallint,
  p_birth_month smallint
)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(
    length(trim(p_city)) between 1 and 100
    and length(trim(p_country)) between 1 and 100
    and p_birth_month between 1 and 12
    and p_birth_day between 1
      and (array[31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])[p_birth_month],
    false
  );
$$;

revoke all on function public.valid_location_and_birthday(text, text, smallint, smallint)
  from public, anon;
grant execute on function public.valid_location_and_birthday(text, text, smallint, smallint)
  to authenticated, service_role;

-- The apply form (R1), as in the R26 migration, with location and birthday.
drop function public.submit_application(
  text, text, text, text, boolean, text, text, text, text[], text, text, text, text, text
);

create function public.submit_application(
  p_first_name text,
  p_surname text,
  p_city text,
  p_country text,
  p_birth_day smallint,
  p_birth_month smallint,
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

  if not public.valid_location_and_birthday(p_city, p_country, p_birth_day, p_birth_month) then
    raise exception 'invalid location or birthday';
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
    location_city,
    location_country,
    birth_day,
    birth_month,
    whatsapp_number,
    linkedin_url,
    private_area_url,
    best_alumnus,
    connection_note,
    comments
  ) values (
    trim(p_first_name),
    trim(p_surname),
    trim(p_city),
    trim(p_country),
    p_birth_day,
    p_birth_month,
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
  text, text, text, text, smallint, smallint, text, text, boolean, text, text, text, text[], text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.submit_application(
  text, text, text, text, smallint, smallint, text, text, boolean, text, text, text, text[], text, text, text, text, text
) to service_role;

-- Add member (R6), as in the R26 migration, with location and birthday.
drop function public.admin_add_member(
  text, text, text, boolean, text, timestamptz, text, text, text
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

  return new_person;
end;
$$;

revoke all on function public.admin_add_member(
  text, text, text, text, smallint, smallint, text, boolean, text, timestamptz, text, text, text
) from public, anon;

grant execute on function public.admin_add_member(
  text, text, text, text, smallint, smallint, text, boolean, text, timestamptz, text, text, text
) to authenticated;


-- Account deletion (R13), as in the R26 migration, also clearing location and birthday.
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
    location_city = null,
    location_country = null,
    birth_day = null,
    birth_month = null,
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
