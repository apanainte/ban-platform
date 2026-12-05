-- Synthetic people only. Emails are @example.com or @bestalumni.net.
-- Phones use the +34 600 000 0xx range, plus the messy forms from the BAN files.
-- Dates are relative to now() so "expired yesterday" and "expires tomorrow"
-- stay true whenever the database is reset.

create function pg_temp.pid(i integer)
returns uuid
language sql
immutable
as $$
  select ('20000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid
$$;

create function pg_temp.mid(i integer)
returns uuid
language sql
immutable
as $$
  select ('30000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid
$$;

insert into public.local_groups (name, aliases)
values
  ('Athens', '{}'),
  ('Lisbon', '{}'),
  ('Iasi', array['Iasi', 'BEST Iasi', 'Iasi ']),
  ('Bucharest', '{}'),
  ('Budapest', '{}'),
  ('Madrid', '{}'),
  ('Rome', '{}'),
  ('Warsaw', '{}'),
  ('Vienna', '{}'),
  ('Coimbra', '{}'),
  ('Porto', '{}'),
  ('Zagreb', '{}');

insert into public.mailing_lists (name, group_address, description)
values
  (
    'Announcements',
    'announcements@lists.example.com',
    'News from the board.'
  ),
  (
    'Events',
    'events@lists.example.com',
    'Invitations to alumni events.'
  ),
  (
    'Jobs',
    'jobs@lists.example.com',
    'Job posts shared by members.'
  );

-- 1 admin and active member, with a login id for the row-level checks.
-- 2 another active member, with a login id.
-- 3 applied, 4 rejected, 5 accepted and not paid.
-- 6 suspended, 7 cancelled.
-- 8 member whose end was yesterday, 9 member who expires tomorrow.
-- 10 personal, BAN and payer emails on one person.
-- 11 phone with no +, 12 phone with 00, 18 and 19 other messy phones.
-- 13 bank transfer of 9.79, 14 bank transfer of 20 covering two years.
-- 15 not a BEST alumnus. 16 two local groups. 17 the Iasi group.
-- 21 and 22 share one phone number. 30-36 are older expired members.
-- 20 is an imported membership. Everyone else is an active member.
insert into public.people (
  id,
  user_id,
  member_number,
  full_name,
  whatsapp_number,
  linkedin_url,
  private_area_url,
  best_alumnus,
  connection_note,
  admin_note
)
select
  pg_temp.pid(i),
  case
    when i = 1 then '10000000-0000-4000-8000-000000000001'::uuid
    when i = 2 then '10000000-0000-4000-8000-000000000002'::uuid
    when i = 8 then '10000000-0000-4000-8000-000000000008'::uuid
    else null
  end,
  case
    when i <= 2 then i
    when i >= 6 then i - 3
    else null
  end,
  'Synthetic Person ' || lpad(i::text, 2, '0'),
  case
    when i = 11 then '34600000011'
    when i = 12 then '0034600000012'
    when i = 18 then '(+34) 600 000 018'
    when i = 19 then '+34 600 000 019'
    when i = 22 then '+34600000021'
    else '+34600000' || lpad(i::text, 3, '0')
  end,
  case
    when i = 28 then null
    else 'https://www.linkedin.com/in/synthetic-person-' || lpad(i::text, 2, '0')
  end,
  case
    when i % 2 = 0
      then 'https://private-area.example.com/u/synthetic-' || lpad(i::text, 2, '0')
    else null
  end,
  i <> 15,
  case
    when i = 15 then 'A guest of a local group during a project week.'
    else null
  end,
  case
    when i = 6 then 'Suspended after a board decision. Synthetic note.'
    else null
  end
from generate_series(1, 50) as i;

-- Login ids for the row-level checks. Sign-in adds further rows and does not
-- replace these.
insert into public.person_auth_users (user_id, person_id)
select user_id, id
from public.people
where user_id is not null;

insert into public.emails (person_id, address, kind, is_primary)
select
  pg_temp.pid(i),
  'synthetic.person.' || lpad(i::text, 2, '0') || '@example.com',
  'personal',
  true
from generate_series(1, 50) as i;

-- Members have a BAN address as well as a personal one. Applicants do not.
insert into public.emails (person_id, address, kind, is_primary)
select
  pg_temp.pid(i),
  'synthetic.person.' || lpad(i::text, 2, '0') || '@bestalumni.net',
  'ban',
  false
from generate_series(1, 50) as i
where i not in (3, 4, 5);

-- The payer address differs from the registrant address. Same person id.
insert into public.emails (person_id, address, kind, is_primary)
values (
  pg_temp.pid(10),
  'synthetic.payer.10@example.com',
  'personal',
  false
);

insert into public.applications (
  person_id,
  applied_at,
  status,
  reviewed_by,
  reviewed_at
)
select
  pg_temp.pid(i),
  now() - interval '400 days' + (i || ' days')::interval,
  case
    when i = 3 then 'applied'
    when i = 4 then 'rejected'
    else 'accepted'
  end,
  case when i = 3 then null else pg_temp.pid(1) end,
  case
    when i = 3 then null
    else now() - interval '390 days' + (i || ' days')::interval
  end
from generate_series(1, 50) as i;

insert into public.consents (person_id, statement, text_version, agreed_at)
select
  pg_temp.pid(i),
  'I agree that BAN keeps my name, email, phone and local groups to run membership.',
  '2026-01',
  now() - interval '400 days' + (i || ' days')::interval
from generate_series(1, 50) as i;

insert into public.memberships (
  id,
  person_id,
  status,
  started_at,
  ends_at,
  source,
  stripe_customer_id,
  stripe_subscription_id,
  note
)
select
  pg_temp.mid(i),
  pg_temp.pid(i),
  case
    when i = 6 then 'suspended'
    when i = 7 then 'cancelled'
    else 'member'
  end,
  case
    when i = 8 then now() - interval '1 year 1 day'
    when i = 14 then now() - interval '1 year'
    when i between 30 and 36
      then now() - interval '1 year' - ((i - 28) || ' days')::interval
    else now() - interval '30 days'
  end,
  case
    when i = 8 then now() - interval '1 day'
    when i = 9 then now() + interval '1 day'
    when i = 14 then now() - interval '1 year' + interval '2 years'
    when i = 6 then now() + interval '200 days'
    when i = 7 then now() + interval '80 days'
    when i between 30 and 36 then now() - ((i - 28) || ' days')::interval
    else now() + ((20 + i) || ' days')::interval
  end,
  case
    when i in (13, 14) then 'manual'
    when i = 20 then 'import'
    else 'stripe'
  end,
  case
    when i in (13, 14, 20) then null
    else 'cus_synthetic_' || lpad(i::text, 2, '0')
  end,
  case
    when i in (13, 14, 20) then null
    else 'sub_synthetic_' || lpad(i::text, 2, '0')
  end,
  case
    when i = 6 then 'Suspended after a board decision. Synthetic note.'
    when i in (13, 14) then 'Recorded by hand from a bank transfer. Synthetic note.'
    when i = 20 then 'Imported from the synthetic payments log.'
    else null
  end
from generate_series(1, 50) as i
where i not in (3, 4, 5);

insert into public.payments (
  person_id,
  membership_id,
  method,
  amount,
  currency,
  paid_on,
  stripe_payment_intent_id,
  stripe_invoice_id,
  bank_reference
)
select
  pg_temp.pid(i),
  pg_temp.mid(i),
  case
    when i in (13, 14) then 'bank_transfer'
    when i = 20 then 'manual'
    else 'stripe'
  end,
  case
    when i = 13 then 9.79
    when i = 14 then 20
    else 10
  end,
  'EUR',
  case
    when i = 14 then (now() - interval '1 year')::date
    when i = 8 then (now() - interval '1 year 1 day')::date
    else (now() - interval '30 days')::date
  end,
  case
    when i in (13, 14, 20) then null
    else 'pi_synthetic_' || lpad(i::text, 2, '0')
  end,
  case
    when i in (13, 14, 20) then null
    else 'in_synthetic_' || lpad(i::text, 2, '0')
  end,
  case
    when i = 13 then 'SYN-BANK-0013'
    when i = 14 then 'SYN-BANK-0014'
    else null
  end
from generate_series(1, 50) as i
where i not in (3, 4, 5);

insert into public.roles (person_id, role)
values (pg_temp.pid(1), 'admin');

insert into public.person_local_groups (person_id, local_group_id)
select pg_temp.pid(i), g.id
from generate_series(1, 50) as i
join public.local_groups as g
  on g.name = (
    array[
      'Athens', 'Lisbon', 'Iasi', 'Bucharest', 'Budapest', 'Madrid',
      'Rome', 'Warsaw', 'Vienna', 'Coimbra', 'Porto', 'Zagreb'
    ]
  )[1 + (i % 12)]
where i not in (15, 16, 17);

insert into public.person_local_groups (person_id, local_group_id)
select pg_temp.pid(16), id
from public.local_groups
where name in ('Athens', 'Lisbon');

insert into public.person_local_groups (person_id, local_group_id)
select pg_temp.pid(17), id
from public.local_groups
where name = 'Iasi';

insert into public.list_subscriptions (
  person_id,
  mailing_list_id,
  wants_it,
  in_group,
  wanted_at,
  in_group_at,
  ticked_by
)
select
  pg_temp.pid(1),
  id,
  true,
  true,
  now() - interval '20 days',
  now() - interval '18 days',
  pg_temp.pid(1)
from public.mailing_lists
where group_address = 'announcements@lists.example.com';

insert into public.list_subscriptions (
  person_id,
  mailing_list_id,
  wants_it,
  in_group,
  wanted_at,
  in_group_at,
  ticked_by
)
select
  pg_temp.pid(2),
  id,
  true,
  false,
  now() - interval '5 days',
  null,
  null
from public.mailing_lists
where group_address = 'events@lists.example.com';

insert into public.list_subscriptions (
  person_id,
  mailing_list_id,
  wants_it,
  in_group,
  wanted_at,
  in_group_at,
  ticked_by
)
select
  pg_temp.pid(8),
  id,
  true,
  true,
  now() - interval '400 days',
  now() - interval '390 days',
  pg_temp.pid(1)
from public.mailing_lists
where group_address = 'announcements@lists.example.com';

insert into public.whatsapp (person_id, invite_opened_at, in_community_at, ticked_by)
values
  (
    pg_temp.pid(1),
    now() - interval '10 days',
    now() - interval '9 days',
    pg_temp.pid(1)
  ),
  (pg_temp.pid(2), now() - interval '2 days', null, null),
  (pg_temp.pid(8), now() - interval '40 days', null, null);

insert into public.audit_log (actor_id, action, target_person_id, details)
values
  (
    pg_temp.pid(1),
    'suspend',
    pg_temp.pid(6),
    'Suspended after a board decision. Synthetic note.'
  ),
  (
    pg_temp.pid(1),
    'reject',
    pg_temp.pid(4),
    'The application did not show a link to BEST. Synthetic reason, for admins only.'
  );

select setval(
  'public.member_number_seq',
  (select max(member_number) from public.people)
);
