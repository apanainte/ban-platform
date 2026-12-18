-- My Account (docs/PRD.md, R32), 2026-12-18. It replaces the profile (R10)
-- and adds the location and birthday (R27), the LinkedIn profile and the
-- BEST Private Area link. Location and birthday are required, as on the
-- apply form; LinkedIn and the Private Area link stay optional.
drop function public.member_update_profile(text, text, text, text[]);

create function public.member_update_profile(
  p_first_name text,
  p_surname text,
  p_whatsapp text,
  p_local_group_names text[],
  p_city text,
  p_country text,
  p_birth_day smallint,
  p_birth_month smallint,
  p_linkedin_url text,
  p_private_area_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := public.require_active_member();
  group_ids uuid[];
  alumnus boolean;
begin
  if not public.valid_person_name(p_first_name, p_surname) then
    raise exception 'invalid name';
  end if;

  if p_whatsapp is null or p_whatsapp !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'invalid whatsapp';
  end if;

  if not public.valid_location_and_birthday(p_city, p_country, p_birth_day, p_birth_month) then
    raise exception 'invalid location or birthday';
  end if;

  if p_linkedin_url is not null
    and p_linkedin_url !~ '^https://(www\.)?linkedin\.com/in/[^[:space:]/]+/?$' then
    raise exception 'invalid linkedin';
  end if;

  if p_private_area_url is not null
    and p_private_area_url !~ '^https?://[^[:space:]]+$' then
    raise exception 'invalid private area url';
  end if;

  select best_alumnus into alumnus from public.people where id = me;

  group_ids := public.resolve_local_groups(p_local_group_names);

  if alumnus and cardinality(group_ids) = 0 then
    raise exception 'local groups required';
  end if;

  update public.people
  set
    first_name = trim(p_first_name),
    surname = trim(p_surname),
    whatsapp_number = p_whatsapp,
    location_city = trim(p_city),
    location_country = trim(p_country),
    birth_day = p_birth_day,
    birth_month = p_birth_month,
    linkedin_url = p_linkedin_url,
    private_area_url = p_private_area_url
  where id = me;

  delete from public.person_local_groups
  where person_id = me and local_group_id <> all (group_ids);

  insert into public.person_local_groups (person_id, local_group_id)
  select me, gid from unnest(group_ids) as gid
  on conflict do nothing;
end;
$$;

revoke all on function public.member_update_profile(
  text, text, text, text[], text, text, smallint, smallint, text, text
) from public, anon;

grant execute on function public.member_update_profile(
  text, text, text, text[], text, text, smallint, smallint, text, text
) to authenticated;
