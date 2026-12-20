-- R46: posts from the board. An admin publishes a short post; active
-- members read it on their home page. Only the two admin functions below
-- write the table, and both write the audit log (R21).

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 4000),
  published_at timestamptz not null default now(),
  published_by uuid references public.people (id) on delete set null
);

create index posts_published_idx on public.posts (published_at desc);

alter table public.posts enable row level security;

revoke all on table public.posts from public, anon, authenticated;
grant select on table public.posts to authenticated;
grant select, insert, update, delete on table public.posts to service_role;

-- Active members and admins read the posts; nobody else does. Active is
-- judged on the latest membership, as everywhere else.
create policy posts_select on public.posts
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from (
        select m.status, m.ends_at
        from public.memberships as m
        where m.person_id = public.current_person_id()
        order by m.started_at desc, m.id desc
        limit 1
      ) as latest
      where public.is_active_member(latest.status, latest.ends_at, now())
    )
  );

create function public.admin_publish_post(p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  created uuid;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  if p_title is null or length(trim(p_title)) not between 1 and 120
    or p_body is null or length(trim(p_body)) not between 1 and 4000
  then
    raise exception 'invalid post';
  end if;

  insert into public.posts (title, body, published_by)
  values (trim(p_title), trim(p_body), public.current_person_id())
  returning id into created;

  insert into public.audit_log (actor_id, action, details)
  values (public.current_person_id(), 'post_published', trim(p_title));

  return created;
end;
$$;

-- A post published by mistake can be taken down. The audit log keeps its
-- title.
create function public.admin_delete_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  old_title text;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;

  delete from public.posts
  where id = p_post_id
  returning title into old_title;

  if not found then
    raise exception 'post not found';
  end if;

  insert into public.audit_log (actor_id, action, details)
  values (public.current_person_id(), 'post_deleted', old_title);
end;
$$;

revoke all on function public.admin_publish_post(text, text) from public, anon;
grant execute on function public.admin_publish_post(text, text) to authenticated;
revoke all on function public.admin_delete_post(uuid) from public, anon;
grant execute on function public.admin_delete_post(uuid) to authenticated;
