-- The application form after the comparison with the old Google Form
-- (README, R1, 2026-12-09):
-- - LinkedIn is optional;
-- - "How are you connected?" is open to everyone and kept when given,
--   required only from people who are not BEST alumni;
-- - a new optional comments box, kept on the person, in the data download
--   and cleared when the account is deleted;
-- - local groups are typed as text, one name or a list. Each name is matched
--   to a known group or one of its other spellings, case aside; a name the
--   platform does not know becomes a new group, so admins see it as typed
--   and can later record it as another spelling of a known group.

alter table public.people
  add column comments text check (comments is null or length(comments) <= 2000);

-- Turns typed names into local group ids, adding the names it does not know.
-- Only the functions below call it.
create function public.resolve_local_groups(p_names text[])
returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  ids uuid[] := '{}';
  typed text;
  clean text;
  found uuid;
begin
  foreach typed in array coalesce(p_names, '{}') loop
    clean := regexp_replace(trim(coalesce(typed, '')), '[[:space:]]+', ' ', 'g');
    if length(clean) = 0 then
      continue;
    end if;
    if length(clean) > 80 or clean ~ '[,;]' then
      raise exception 'invalid local group';
    end if;

    select g.id into found
    from public.local_groups as g
    where lower(g.name) = lower(clean)
      or exists (
        select 1 from unnest(g.aliases) as alias where lower(trim(alias)) = lower(clean)
      )
    order by (lower(g.name) = lower(clean)) desc, g.name
    limit 1;

    if found is null then
      insert into public.local_groups (name) values (clean)
      on conflict (name) do nothing
      returning id into found;
      if found is null then
        select id into found from public.local_groups where name = clean;
      end if;
    end if;

    if not (found = any (ids)) then
      ids := ids || found;
    end if;
  end loop;

  if cardinality(ids) > 10 then
    raise exception 'too many local groups';
  end if;

  return ids;
end;
$$;

revoke all on function public.resolve_local_groups(text[]) from public, anon, authenticated;

drop function public.submit_application(
  text, text, text, boolean, text, text, text, uuid[], text, text, text, text
);

create function public.submit_application(
  p_full_name text,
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

  if p_full_name is null or length(trim(p_full_name)) = 0 then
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
    full_name,
    whatsapp_number,
    linkedin_url,
    private_area_url,
    best_alumnus,
    connection_note,
    comments
  ) values (
    trim(p_full_name),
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
    'full_name', trim(p_full_name)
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
  text, text, text, boolean, text, text, text, text[], text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.submit_application(
  text, text, text, boolean, text, text, text, text[], text, text, text, text, text
) to service_role;

-- Account deletion (R13), as in M7, now also clearing the comments.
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
    full_name = 'Deleted member',
    member_number = null,
    whatsapp_number = null,
    linkedin_url = null,
    private_area_url = null,
    connection_note = case when best_alumnus then null else 'Account deleted' end,
    comments = null,
    admin_note = null,
    user_id = null,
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

-- Name, WhatsApp number and local groups, as in M4, with the groups typed.
drop function public.member_update_profile(text, text, uuid[]);

create function public.member_update_profile(
  p_full_name text,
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
  if p_full_name is null
    or length(trim(p_full_name)) = 0
    or length(trim(p_full_name)) > 200
  then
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
  set full_name = trim(p_full_name), whatsapp_number = p_whatsapp
  where id = me;

  delete from public.person_local_groups
  where person_id = me and local_group_id <> all (group_ids);

  insert into public.person_local_groups (person_id, local_group_id)
  select me, gid from unnest(group_ids) as gid
  on conflict do nothing;
end;
$$;

revoke all on function public.member_update_profile(text, text, text[]) from public, anon;

grant execute on function public.member_update_profile(text, text, text[]) to authenticated;
