-- M2 apply and review. Writes from the public form go through
-- submit_application, which only the secret key (service_role) may call.
-- Admin decisions go through review_application, which runs as the caller
-- so row-level security still applies, and which checks is_admin().

grant update on public.applications to authenticated;
grant insert on public.outbox to authenticated;
grant insert on public.audit_log to authenticated;

create policy applications_update_admin on public.applications
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy outbox_insert_admin on public.outbox
  for insert to authenticated
  with check (public.is_admin());

create policy audit_log_insert_admin on public.audit_log
  for insert to authenticated
  with check (
    public.is_admin()
    and actor_id = public.current_person_id()
  );

create function public.submit_application(
  p_full_name text,
  p_email text,
  p_whatsapp text,
  p_best_alumnus boolean,
  p_connection_note text,
  p_linkedin_url text,
  p_private_area_url text,
  p_local_group_ids uuid[],
  p_consent_statement text,
  p_consent_version text,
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
  application_status text;
  membership_status text;
  membership_end timestamptz;
  group_count integer;
begin
  if p_email is null or p_email <> lower(p_email) or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    raise exception 'invalid email';
  end if;

  if p_whatsapp is null or p_whatsapp !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'invalid whatsapp';
  end if;

  if p_linkedin_url is null
    or p_linkedin_url !~ '^https://(www\.)?linkedin\.com/in/[^[:space:]/]+/?$' then
    raise exception 'invalid linkedin';
  end if;

  if p_private_area_url is not null
    and p_private_area_url !~ '^https?://[^[:space:]]+$' then
    raise exception 'invalid private area url';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'invalid name';
  end if;

  if p_consent_statement is null or length(trim(p_consent_statement)) = 0
    or p_consent_version is null or length(trim(p_consent_version)) = 0 then
    raise exception 'consent required';
  end if;

  if p_received_body is null or length(trim(p_received_body)) = 0 then
    raise exception 'missing received email';
  end if;

  group_count := coalesce(array_length(p_local_group_ids, 1), 0);

  if p_best_alumnus and group_count < 1 then
    raise exception 'local groups required';
  end if;

  if not p_best_alumnus and (
    p_connection_note is null or length(trim(p_connection_note)) = 0
  ) then
    raise exception 'connection note required';
  end if;

  if group_count > 0 and exists (
    select 1
    from unnest(p_local_group_ids) as gid
    where not exists (
      select 1 from public.local_groups where id = gid
    )
  ) then
    raise exception 'unknown local group';
  end if;

  select person_id into existing_person
  from public.emails
  where address = p_email;

  if existing_person is not null then
    return public.submit_application_known(existing_person);
  end if;

  -- A new @bestalumni.net address cannot be a personal email. The caller
  -- shows the same page and stores nothing. Refuse here as a backstop.
  if p_email like '%@bestalumni.net' then
    raise exception 'ban address cannot start an application';
  end if;

  insert into public.people (
    full_name,
    whatsapp_number,
    linkedin_url,
    private_area_url,
    best_alumnus,
    connection_note
  ) values (
    trim(p_full_name),
    p_whatsapp,
    p_linkedin_url,
    p_private_area_url,
    p_best_alumnus,
    case when p_best_alumnus then null else trim(p_connection_note) end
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
    from unnest(p_local_group_ids) as gid
    on conflict do nothing;
  end if;

  insert into public.outbox (person_id, to_address, template, body)
  values (new_person, p_email, 'application_received', p_received_body);

  return jsonb_build_object(
    'outcome', 'created',
    'person_id', new_person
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

create function public.submit_application_known(p_person_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'outcome', 'known',
    'person_id', p_person_id,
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

revoke all on function public.submit_application(
  text, text, text, boolean, text, text, text, uuid[], text, text, text
) from public, anon, authenticated;

revoke all on function public.submit_application_known(uuid) from public, anon, authenticated;

grant execute on function public.submit_application(
  text, text, text, boolean, text, text, text, uuid[], text, text, text
) to service_role;

grant execute on function public.submit_application_known(uuid) to service_role;

create function public.review_application(
  p_application_id uuid,
  p_decision text,
  p_reason text,
  p_body text
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  target uuid;
  template_name text;
  action_name text;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_decision = 'accepted' then
    template_name := 'accepted';
    action_name := 'accept';
  elsif p_decision = 'rejected' then
    template_name := 'rejected';
    action_name := 'reject';
    if p_reason is null or length(trim(p_reason)) = 0 then
      raise exception 'reason required';
    end if;
  else
    raise exception 'bad decision';
  end if;

  if p_body is null or length(trim(p_body)) = 0 then
    raise exception 'missing email body';
  end if;

  update public.applications
  set
    status = p_decision,
    reviewed_by = public.current_person_id(),
    reviewed_at = now()
  where id = p_application_id
    and status = 'applied'
  returning person_id into target;

  if target is null then
    raise exception 'not awaiting review';
  end if;

  insert into public.outbox (person_id, to_address, template, body)
  select
    target,
    address,
    template_name,
    p_body
  from public.emails
  where person_id = target
    and is_primary;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (
    public.current_person_id(),
    action_name,
    target,
    case when p_decision = 'rejected' then trim(p_reason) else null end
  );
end;
$$;

revoke all on function public.review_application(uuid, text, text, text) from public, anon;
grant execute on function public.review_application(uuid, text, text, text) to authenticated;
