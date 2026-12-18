-- An admin corrects a name (docs/PRD.md, R26) on the member page (R31),
-- 2026-12-18. The one-time split of the old full names is wrong for some
-- people. The audit log keeps the name before the change, so a wrong
-- correction can be put right; account deletion clears it with the rest.

create function public.admin_set_name(
  p_person_id uuid,
  p_first_name text,
  p_surname text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  old_name text;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if not public.valid_person_name(p_first_name, p_surname) then
    raise exception 'invalid name';
  end if;

  select full_name into old_name
  from public.people
  where id = p_person_id
  for update;

  if not found then
    raise exception 'person not found';
  end if;

  update public.people
  set first_name = trim(p_first_name), surname = trim(p_surname)
  where id = p_person_id;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (public.current_person_id(), 'set_name', p_person_id, 'Was: ' || old_name);
end;
$$;

revoke all on function public.admin_set_name(uuid, text, text) from public, anon;
grant execute on function public.admin_set_name(uuid, text, text) to authenticated;
