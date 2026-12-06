-- M4 part 1. The member area writes (R10 to R12).
-- Members get no direct table writes. Each write below finds the person
-- from the session, checks they are an active member, and takes no person
-- id from the caller. in_group, the end date, the status, the member number
-- and the admin note have no member function: only admins change them.

create function public.require_active_member()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := public.current_person_id();
begin
  if me is null or not public.person_is_active(me, now()) then
    raise exception 'not an active member';
  end if;
  return me;
end;
$$;

revoke all on function public.require_active_member() from public, anon, authenticated;

-- Name, WhatsApp number and local groups. best_alumnus stays as applied.
create function public.member_update_profile(
  p_full_name text,
  p_whatsapp text,
  p_local_group_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  group_ids uuid[] := coalesce(p_local_group_ids, '{}');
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

  if array_position(group_ids, null) is not null or exists (
    select 1
    from unnest(group_ids) as gid
    where not exists (select 1 from public.local_groups where id = gid)
  ) then
    raise exception 'unknown local group';
  end if;

  select best_alumnus into alumnus from public.people where id = me;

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

create function public.member_set_primary_email(p_email_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
begin
  if not exists (
    select 1 from public.emails where id = p_email_id and person_id = me
  ) then
    raise exception 'email not found';
  end if;

  update public.emails
  set is_primary = false
  where person_id = me and is_primary and id <> p_email_id;

  update public.emails set is_primary = true where id = p_email_id;
end;
$$;

-- Never the last email, never the one this session signed in with.
-- The auth users of that address are unlinked and deleted, so it can no
-- longer sign in and its sessions end.
create function public.member_remove_email(p_email_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  removed_address text;
  removed_primary boolean;
  signed_in text;
  removed_users uuid[];
begin
  select address, is_primary into removed_address, removed_primary
  from public.emails
  where id = p_email_id and person_id = me
  for update;

  if removed_address is null then
    raise exception 'email not found';
  end if;

  if (select count(*) from public.emails where person_id = me) < 2 then
    raise exception 'last email';
  end if;

  select lower(email) into signed_in from auth.users where id = auth.uid();

  if signed_in is null or signed_in = removed_address then
    raise exception 'signed in with this email';
  end if;

  delete from public.emails where id = p_email_id;

  if removed_primary then
    update public.emails
    set is_primary = true
    where id = (
      select id
      from public.emails
      where person_id = me
      order by (address = signed_in) desc, address
      limit 1
    );
  end if;

  with unlinked as (
    delete from public.person_auth_users as link
    using auth.users as u
    where link.person_id = me
      and link.user_id = u.id
      and lower(u.email) = removed_address
    returning link.user_id
  )
  select coalesce(array_agg(user_id), '{}') into removed_users from unlinked;

  delete from auth.users where id = any (removed_users);
end;
$$;

-- On sets wants_it and, when it was off, wanted_at. Off keeps wanted_at.
create function public.member_set_list(p_mailing_list_id uuid, p_wants boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
begin
  if p_wants is null then
    raise exception 'choice required';
  end if;

  if not exists (select 1 from public.mailing_lists where id = p_mailing_list_id) then
    raise exception 'unknown list';
  end if;

  insert into public.list_subscriptions as sub (
    person_id,
    mailing_list_id,
    wants_it,
    in_group,
    wanted_at
  )
  values (me, p_mailing_list_id, p_wants, false, case when p_wants then now() end)
  on conflict (person_id, mailing_list_id) do update
  set
    wants_it = excluded.wants_it,
    wanted_at = case
      when excluded.wants_it and not sub.wants_it then now()
      else sub.wanted_at
    end;
end;
$$;

-- R13: every list off in one call. Returns how many were on.
create function public.member_turn_off_lists()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  changed integer;
begin
  update public.list_subscriptions
  set wants_it = false
  where person_id = me and wants_it;

  get diagnostics changed = row_count;
  return changed;
end;
$$;

-- R12: the first opening is kept.
create function public.member_open_whatsapp_invite()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
begin
  insert into public.whatsapp as w (person_id, invite_opened_at)
  values (me, now())
  on conflict (person_id) do update
  set invite_opened_at = coalesce(w.invite_opened_at, excluded.invite_opened_at);
end;
$$;

revoke all on function public.member_update_profile(text, text, uuid[]) from public, anon;
revoke all on function public.member_set_primary_email(uuid) from public, anon;
revoke all on function public.member_remove_email(uuid) from public, anon;
revoke all on function public.member_set_list(uuid, boolean) from public, anon;
revoke all on function public.member_turn_off_lists() from public, anon;
revoke all on function public.member_open_whatsapp_invite() from public, anon;

grant execute on function public.member_update_profile(text, text, uuid[]) to authenticated;
grant execute on function public.member_set_primary_email(uuid) to authenticated;
grant execute on function public.member_remove_email(uuid) to authenticated;
grant execute on function public.member_set_list(uuid, boolean) to authenticated;
grant execute on function public.member_turn_off_lists() to authenticated;
grant execute on function public.member_open_whatsapp_invite() to authenticated;
