-- M3. Several auth users can belong to one person.
-- people.user_id stays for the seed and the row-level checks that read that
-- column. Sign-in does not write it: a second email would replace the first
-- session. current_person_id reads person_auth_users instead.

create table public.person_auth_users (
  user_id uuid primary key,
  person_id uuid not null references public.people (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index person_auth_users_person_id_idx
  on public.person_auth_users (person_id);

-- Copies any login id already stored on people. On a fresh reset the table
-- is still empty here; the seed inserts the synthetic login ids.
insert into public.person_auth_users (user_id, person_id)
select user_id, id
from public.people
where user_id is not null;

create or replace function public.current_person_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select person_id
  from public.person_auth_users
  where user_id = auth.uid()
$$;

alter table public.person_auth_users enable row level security;

create policy person_auth_users_select on public.person_auth_users
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

revoke insert, update, delete, truncate, references, trigger
  on table public.person_auth_users from anon, authenticated;

grant select on table public.person_auth_users to anon, authenticated;

-- The service role links an auth user to a person. authenticated does not.
grant select, insert on table public.person_auth_users to service_role;

-- Supabase grants execute to anon when a function is created. Revoke that grant.
create function public.link_auth_user(p_person_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  linked uuid;
begin
  if p_person_id is null or p_user_id is null then
    raise exception 'auth user missing';
  end if;

  if not exists (select 1 from public.people where id = p_person_id) then
    raise exception 'person not found';
  end if;

  insert into public.person_auth_users (user_id, person_id)
  values (p_user_id, p_person_id)
  on conflict (user_id) do nothing;

  select person_id into linked
  from public.person_auth_users
  where user_id = p_user_id;

  if linked is distinct from p_person_id then
    raise exception 'auth user linked to another person';
  end if;
end;
$$;

revoke all on function public.link_auth_user(uuid, uuid) from public, anon, authenticated;
grant execute on function public.link_auth_user(uuid, uuid) to service_role;
