-- R45: the sign-in email also carries a 6-digit code. Wrong codes are
-- counted per email row, at most 5 in 15 minutes (ADR-028). An unknown
-- address has no row, so nothing about it is stored. The rows go with the
-- email row, like the link sends of R9a.

create table public.sign_in_code_failures (
  id uuid primary key default gen_random_uuid(),
  email_id uuid not null references public.emails (id) on delete cascade,
  tried_at timestamptz not null
);

create index sign_in_code_failures_email_tried_idx
  on public.sign_in_code_failures (email_id, tried_at desc);

alter table public.sign_in_code_failures enable row level security;

revoke all on table public.sign_in_code_failures from public, anon, authenticated;
grant select, insert, delete on table public.sign_in_code_failures to service_role;
