-- M4 part 2. My data (R13): the download and the account deletion.
-- Both find the person from the session and take no person id.

-- Everything stored about the signed-in member, as one JSON document.
-- Row-level security shows the outbox to admins only, so this function
-- reads the emails written to the member for them. Not audit_log and not
-- stripe_events. The application leaves out the reviewer.
create function public.member_export_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  addresses text[];
begin
  select coalesce(array_agg(address), '{}') into addresses
  from public.emails
  where person_id = me;

  return jsonb_build_object(
    'exported_at', now(),
    'person', (
      select to_jsonb(p) - 'user_id'
      from public.people as p
      where p.id = me
    ),
    'emails', coalesce((
      select jsonb_agg(
        jsonb_build_object('address', e.address, 'kind', e.kind, 'is_primary', e.is_primary)
        order by e.address
      )
      from public.emails as e
      where e.person_id = me
    ), '[]'::jsonb),
    'local_groups', coalesce((
      select jsonb_agg(g.name order by g.name)
      from public.person_local_groups as pg
      join public.local_groups as g on g.id = pg.local_group_id
      where pg.person_id = me
    ), '[]'::jsonb),
    'application', (
      select jsonb_build_object(
        'applied_at', a.applied_at,
        'status', a.status,
        'reviewed_at', a.reviewed_at
      )
      from public.applications as a
      where a.person_id = me
    ),
    'memberships', coalesce((
      select jsonb_agg(to_jsonb(m) - 'id' - 'person_id' order by m.started_at)
      from public.memberships as m
      where m.person_id = me
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(pay) - 'id' - 'person_id' - 'membership_id' order by pay.paid_on)
      from public.payments as pay
      where pay.person_id = me
    ), '[]'::jsonb),
    'consents', coalesce((
      select jsonb_agg(to_jsonb(c) - 'id' - 'person_id' order by c.agreed_at)
      from public.consents as c
      where c.person_id = me
    ), '[]'::jsonb),
    'mailing_lists', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'list', l.name,
          'group_address', l.group_address,
          'wants_it', s.wants_it,
          'wanted_at', s.wanted_at,
          'in_group', s.in_group,
          'in_group_at', s.in_group_at
        )
        order by l.name
      )
      from public.list_subscriptions as s
      join public.mailing_lists as l on l.id = s.mailing_list_id
      where s.person_id = me
    ), '[]'::jsonb),
    'whatsapp', (
      select jsonb_build_object(
        'invite_opened_at', w.invite_opened_at,
        'in_community_at', w.in_community_at
      )
      from public.whatsapp as w
      where w.person_id = me
    ),
    'emails_written_to_you', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'to', o.to_address,
          'template', o.template,
          'subject', o.subject,
          'body', o.body,
          'created_at', o.created_at
        )
        order by o.created_at
      )
      from public.outbox as o
      where o.person_id = me or o.to_address = any (addresses)
    ), '[]'::jsonb)
  );
end;
$$;

-- Deletes the account of the signed-in member (R13, decisions B and D).
-- The app cancels the Stripe subscriptions before it calls this. The person
-- row stays, emptied, so the payments keep a row to point to. The auth
-- users go in the same transaction, so no address of theirs can sign in.
-- Three checks on the tables need a value where the rule says empty, so a
-- fixed text stands in: the connection note of someone who is not a BEST
-- alumnus, the note of a manual membership, and a bank reference.
create function public.member_delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  addresses text[];
  removed_users uuid[];
begin
  if exists (select 1 from public.roles where person_id = me and role = 'admin') then
    raise exception 'admin cannot delete';
  end if;

  perform 1 from public.people where id = me for update;

  select coalesce(array_agg(address), '{}') into addresses
  from public.emails
  where person_id = me;

  with unlinked as (
    delete from public.person_auth_users
    where person_id = me
    returning user_id
  )
  select coalesce(array_agg(user_id), '{}') into removed_users from unlinked;

  delete from auth.users
  where id = any (removed_users) or lower(email) = any (addresses);

  delete from public.outbox where person_id = me or to_address = any (addresses);
  delete from public.emails where person_id = me;
  delete from public.person_local_groups where person_id = me;
  delete from public.consents where person_id = me;
  delete from public.list_subscriptions where person_id = me;
  delete from public.whatsapp where person_id = me;

  update public.people
  set
    full_name = 'Deleted member',
    member_number = null,
    whatsapp_number = null,
    linkedin_url = null,
    private_area_url = null,
    connection_note = case when best_alumnus then null else 'Account deleted' end,
    admin_note = null,
    user_id = null,
    stripe_customer_id = null
  where id = me;

  update public.memberships
  set
    status = 'cancelled',
    stripe_customer_id = null,
    stripe_subscription_id = null,
    pending_cancel_subscription_id = null,
    note = case when source = 'manual' then 'Account deleted' else null end
  where person_id = me;

  update public.payments
  set bank_reference = case when method = 'bank_transfer' then 'Removed' else null end
  where person_id = me;

  update public.audit_log set details = null where target_person_id = me;

  insert into public.audit_log (actor_id, action, target_person_id, details)
  values (me, 'account_deleted', me, null);
end;
$$;

revoke all on function public.member_export_data() from public, anon;
revoke all on function public.member_delete_account() from public, anon;

grant execute on function public.member_export_data() to authenticated;
grant execute on function public.member_delete_account() to authenticated;
