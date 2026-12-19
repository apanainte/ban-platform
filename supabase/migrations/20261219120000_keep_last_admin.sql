-- R42: the platform never loses its last admin, and admins are added by a
-- command (ADR-025).

-- Refuses any delete that would leave no admin: a delete on roles, or a
-- person deleted with their roles by cascade. The advisory lock makes two
-- deletes at the same time wait for each other, so both cannot pass. This
-- holds under the default isolation level (read committed), where the check
-- after the lock sees what the other delete committed.
create function public.keep_last_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role <> 'admin' then
    return old;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.roles last admin'));

  if not exists (
    select 1
    from public.roles
    where role = 'admin'
      and person_id <> old.person_id
  ) then
    raise exception 'last admin: add another admin first'
      using errcode = 'P0001';
  end if;

  return old;
end;
$$;

revoke all on function public.keep_last_admin() from public, anon, authenticated;

create trigger roles_keep_last_admin
before delete on public.roles
for each row
execute function public.keep_last_admin();

-- Makes the person with this email an admin. Only the service role and
-- people with database access may call it: npm run admin:grant, or
-- select public.grant_admin(...) in SQL. Answers one word:
-- granted, already_admin, unknown_email, cancelled or suspended.
create function public.grant_admin(p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
  last_status text;
begin
  select e.person_id into target
  from public.emails as e
  where lower(e.address) = lower(trim(coalesce(p_email, '')));

  if target is null then
    return 'unknown_email';
  end if;

  if exists (
    select 1 from public.roles where person_id = target and role = 'admin'
  ) then
    return 'already_admin';
  end if;

  -- A cancelled person gets no sign-in link (R9a), so the role would be
  -- useless. A suspended person must not reach the admin pages (R19).
  select m.status into last_status
  from public.memberships as m
  where m.person_id = target
  order by m.started_at desc, m.id desc
  limit 1;

  if last_status in ('cancelled', 'suspended') then
    return last_status;
  end if;

  -- Two grants at the same time: the second answers already_admin.
  insert into public.roles (person_id, role) values (target, 'admin')
  on conflict do nothing;

  if not found then
    return 'already_admin';
  end if;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (null, 'admin_granted', target, 'By command (R42)');

  return 'granted';
end;
$$;

revoke all on function public.grant_admin(text) from public, anon, authenticated;
grant execute on function public.grant_admin(text) to service_role;
