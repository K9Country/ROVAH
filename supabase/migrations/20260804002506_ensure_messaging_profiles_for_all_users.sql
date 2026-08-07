-- Every reservation needs a stable, non-sensitive guest name for hosts.
-- The original messaging-profile migration backfilled existing accounts but
-- did not create a record for accounts created afterward.

-- First create entries for any accounts that still lack one. Prefer the
-- completed member profile name, then signup metadata, then an email prefix.
insert into public.messaging_profiles (user_id, display_name)
select
  auth_user.id,
  coalesce(
    nullif(trim(guest_profile.full_name), ''),
    nullif(trim(auth_user.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(auth_user.email, ''), '@', 1), ''),
    'ROVAH Member'
  )
from auth.users as auth_user
left join public.guest_profiles as guest_profile on guest_profile.user_id = auth_user.id
on conflict (user_id) do nothing;

-- Existing accounts should display the name the member supplied in their
-- profile, including accounts that were initially backfilled with a fallback.
update public.messaging_profiles as messaging_profile
set
  display_name = trim(guest_profile.full_name),
  updated_at = now()
from public.guest_profiles as guest_profile
where guest_profile.user_id = messaging_profile.user_id
  and nullif(trim(guest_profile.full_name), '') is not null
  and messaging_profile.display_name is distinct from trim(guest_profile.full_name);

-- New accounts receive a messaging profile before they can make a reservation.
create or replace function private.create_messaging_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.messaging_profiles (user_id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'ROVAH Member'
    )
  )
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

revoke all on function private.create_messaging_profile_for_new_user() from public;

drop trigger if exists create_messaging_profile_for_new_user on auth.users;
create trigger create_messaging_profile_for_new_user
after insert on auth.users
for each row execute function private.create_messaging_profile_for_new_user();

-- A member can complete or edit their private profile after signup. Keep only
-- the intentionally public display name synchronized; no other profile data
-- is copied into messaging_profiles.
create or replace function private.sync_messaging_profile_from_guest_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if nullif(trim(new.full_name), '') is not null then
    insert into public.messaging_profiles (user_id, display_name)
    values (new.user_id, trim(new.full_name))
    on conflict (user_id) do update
      set display_name = excluded.display_name,
          updated_at = now();
  end if;

  return new;
end;
$function$;

revoke all on function private.sync_messaging_profile_from_guest_profile() from public;

drop trigger if exists sync_messaging_profile_from_guest_profile on public.guest_profiles;
create trigger sync_messaging_profile_from_guest_profile
after insert or update of full_name on public.guest_profiles
for each row execute function private.sync_messaging_profile_from_guest_profile();
