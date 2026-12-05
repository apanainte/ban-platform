-- Supabase grants every privilege on public tables to anon and authenticated
-- by default. Row-level security blocks insert, update and delete when no
-- policy allows them. It does not block truncate.
--
-- anon keeps select, which the public form uses for the fixed lists.
-- authenticated keeps select, plus the writes the M2 policies allow:
-- update applications, insert outbox, insert audit_log.

revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public
  from anon;

revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public
  from authenticated;

grant update on table public.applications to authenticated;
grant insert on table public.outbox to authenticated;
grant insert on table public.audit_log to authenticated;

alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon;

alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from authenticated;

-- Migrations run as postgres, so this is the default that applies to tables
-- created later in this project. Changing the defaults of supabase_admin is refused
-- (SQLSTATE 42501) by the migration role.
