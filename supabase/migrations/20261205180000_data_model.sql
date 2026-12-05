-- M1 data model. Row-level security is on every table.
-- "Expired" is never stored: public.is_active_member computes it.
-- Keep that function identical to isActiveMember in lib/membership.ts.

create sequence public.member_number_seq as integer;

create table public.people (
  id uuid primary key default gen_random_uuid(),
  -- Set when the person can sign in (M3). No foreign key yet: the seed
  -- does not create auth users, and the local auth schema is not the
  -- source of the member list.
  user_id uuid unique,
  member_number integer unique check (member_number is null or member_number > 0),
  full_name text not null,
  -- Intended form is E.164. The seed still stores the messy forms found
  -- in the BAN files; the form (M2) and the importer (M6) normalise input.
  whatsapp_number text,
  linkedin_url text,
  private_area_url text,
  best_alumnus boolean not null,
  connection_note text,
  admin_note text,
  created_at timestamptz not null default now(),
  check (best_alumnus or connection_note is not null),
  check (
    linkedin_url is null
    or linkedin_url ~ '^https://(www\.)?linkedin\.com/in/[^[:space:]/]+/?$'
  )
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null unique references public.people (id) on delete cascade,
  applied_at timestamptz not null,
  status text not null check (status in ('applied', 'rejected', 'accepted')),
  reviewed_by uuid references public.people (id),
  reviewed_at timestamptz,
  -- For admins only. The rejected email (M2) must not include it.
  rejection_reason text,
  check (
    (
      status = 'applied'
      and reviewed_by is null
      and reviewed_at is null
      and rejection_reason is null
    )
    or (
      status = 'accepted'
      and reviewed_by is not null
      and reviewed_at is not null
      and rejection_reason is null
    )
    or (
      status = 'rejected'
      and reviewed_by is not null
      and reviewed_at is not null
      and rejection_reason is not null
      and length(trim(rejection_reason)) > 0
    )
  )
);

create table public.emails (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  address text not null,
  kind text not null check (kind in ('personal', 'ban')),
  is_primary boolean not null default false,
  check (address = lower(address) and address ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  check (
    (kind = 'ban' and address like '%@bestalumni.net')
    or (kind = 'personal' and address not like '%@bestalumni.net')
  )
);

create unique index emails_address_lower_key on public.emails (lower(address));

create unique index emails_one_primary_per_person
  on public.emails (person_id)
  where is_primary;

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  status text not null check (status in ('member', 'suspended', 'cancelled')),
  started_at timestamptz not null,
  ends_at timestamptz,
  source text not null check (source in ('stripe', 'manual', 'import')),
  stripe_customer_id text,
  stripe_subscription_id text,
  note text,
  check (source <> 'manual' or note is not null),
  check (status <> 'suspended' or note is not null)
);

create index memberships_person_id_idx on public.memberships (person_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  -- Kept after account deletion (R13): the person link is cleared, the
  -- amount and date stay.
  person_id uuid references public.people (id) on delete set null,
  membership_id uuid references public.memberships (id) on delete set null,
  method text not null check (method in ('stripe', 'bank_transfer', 'manual')),
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  paid_on date not null,
  stripe_payment_intent_id text,
  stripe_invoice_id text,
  bank_reference text,
  check (
    (
      method = 'stripe'
      and stripe_payment_intent_id is not null
      and bank_reference is null
    )
    or (
      method = 'bank_transfer'
      and bank_reference is not null
      and stripe_payment_intent_id is null
    )
    or (method = 'manual' and stripe_payment_intent_id is null)
  )
);

create index payments_person_id_idx on public.payments (person_id);

create table public.local_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  -- Other spellings from the BAN files that mean this same group.
  aliases text[] not null default '{}'
);

create table public.person_local_groups (
  person_id uuid not null references public.people (id) on delete cascade,
  local_group_id uuid not null references public.local_groups (id) on delete cascade,
  primary key (person_id, local_group_id)
);

create table public.roles (
  person_id uuid not null references public.people (id) on delete cascade,
  role text not null check (role = 'admin'),
  primary key (person_id, role)
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  statement text not null,
  text_version text not null,
  agreed_at timestamptz not null
);

create index consents_person_id_idx on public.consents (person_id);

create table public.mailing_lists (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  group_address text not null unique,
  description text not null
);

create table public.list_subscriptions (
  person_id uuid not null references public.people (id) on delete cascade,
  mailing_list_id uuid not null references public.mailing_lists (id) on delete cascade,
  wants_it boolean not null,
  in_group boolean not null,
  wanted_at timestamptz,
  in_group_at timestamptz,
  ticked_by uuid references public.people (id),
  primary key (person_id, mailing_list_id),
  check (not wants_it or wanted_at is not null),
  check (not in_group or (in_group_at is not null and ticked_by is not null))
);

create table public.whatsapp (
  person_id uuid primary key references public.people (id) on delete cascade,
  invite_opened_at timestamptz,
  in_community_at timestamptz,
  ticked_by uuid references public.people (id),
  check (in_community_at is null or ticked_by is not null)
);

create table public.outbox (
  id uuid primary key default gen_random_uuid(),
  person_id uuid references public.people (id) on delete set null,
  to_address text not null,
  template text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.people (id),
  action text not null,
  target_person_id uuid references public.people (id),
  details text,
  created_at timestamptz not null default now()
);

create table public.stripe_events (
  id text primary key,
  processed_at timestamptz not null default now()
);

-- Active means status is member and the end is still ahead of as_of.
-- An end equal to as_of is not active. There is no grace period.
create function public.is_active_member(
  membership_status text,
  membership_end timestamptz,
  as_of timestamptz
)
returns boolean
language sql
immutable
as $$
  select membership_status = 'member'
    and membership_end is not null
    and membership_end > as_of
$$;

create function public.current_person_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id
  from public.people
  where user_id = auth.uid()
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.roles
    where person_id = public.current_person_id()
      and role = 'admin'
  )
$$;

-- Latest membership only. Calls is_active_member so policies and the
-- TypeScript helper share one rule.
create function public.person_is_active(target uuid, as_of timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select public.is_active_member(m.status, m.ends_at, as_of)
      from public.memberships as m
      where m.person_id = target
      order by m.started_at desc
      limit 1
    ),
    false
  )
$$;

revoke all on function public.current_person_id() from public;
revoke all on function public.is_admin() from public;
revoke all on function public.person_is_active(uuid, timestamptz) from public;
grant execute on function public.current_person_id() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.person_is_active(uuid, timestamptz) to authenticated;

grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;

alter table public.people enable row level security;
alter table public.applications enable row level security;
alter table public.emails enable row level security;
alter table public.memberships enable row level security;
alter table public.payments enable row level security;
alter table public.local_groups enable row level security;
alter table public.person_local_groups enable row level security;
alter table public.roles enable row level security;
alter table public.consents enable row level security;
alter table public.mailing_lists enable row level security;
alter table public.list_subscriptions enable row level security;
alter table public.whatsapp enable row level security;
alter table public.outbox enable row level security;
alter table public.audit_log enable row level security;
alter table public.stripe_events enable row level security;

create policy people_select on public.people
  for select to authenticated
  using (id = public.current_person_id() or public.is_admin());

create policy applications_select on public.applications
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

create policy emails_select on public.emails
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

create policy memberships_select on public.memberships
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

create policy payments_select on public.payments
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

-- The fixed lists are not personal. The public form (M2) reads local groups.
create policy local_groups_select on public.local_groups
  for select to anon, authenticated
  using (true);

create policy person_local_groups_select on public.person_local_groups
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

create policy roles_select on public.roles
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

create policy consents_select on public.consents
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

create policy mailing_lists_select on public.mailing_lists
  for select to anon, authenticated
  using (true);

create policy list_subscriptions_select on public.list_subscriptions
  for select to authenticated
  using (person_id = public.current_person_id() or public.is_admin());

-- The invite row is visible to the person only while they are active (R12).
create policy whatsapp_select on public.whatsapp
  for select to authenticated
  using (
    public.is_admin()
    or (
      person_id = public.current_person_id()
      and public.person_is_active(person_id, now())
    )
  );

create policy outbox_select on public.outbox
  for select to authenticated
  using (public.is_admin());

create policy audit_log_select on public.audit_log
  for select to authenticated
  using (public.is_admin());

-- stripe_events has no policy: only the service role, which bypasses
-- row-level security, reads or writes processed webhook ids (M3).
