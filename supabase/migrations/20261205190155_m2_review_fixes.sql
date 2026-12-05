-- M2 review fixes from 2026-12-05. Do not edit the M1 migration.
--
-- anon could still execute the helper functions because Supabase grants
-- execute to anon when a function is created. Revoke that. authenticated
-- keeps execute: the row-level security policies call these functions.
--
-- The rejection reason is for admins only. A person can read their own
-- application row, and row-level security cannot hide one column, so the
-- reason leaves applications and lives only in audit_log.

revoke execute on function public.current_person_id() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.person_is_active(uuid, timestamptz) from public, anon;

grant execute on function public.current_person_id() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.person_is_active(uuid, timestamptz) to authenticated;

do $$
declare
  constraint_name text;
begin
  select con.conname into constraint_name
  from pg_constraint as con
  where con.conrelid = 'public.applications'::regclass
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) like '%rejection_reason%';

  if constraint_name is null then
    raise exception 'applications rejection_reason check was not found';
  end if;

  execute format(
    'alter table public.applications drop constraint %I',
    constraint_name
  );
end $$;

alter table public.applications
  add constraint applications_status_review_check
  check (
    (
      status = 'applied'
      and reviewed_by is null
      and reviewed_at is null
    )
    or (
      status in ('accepted', 'rejected')
      and reviewed_by is not null
      and reviewed_at is not null
    )
  );

alter table public.applications drop column rejection_reason;
