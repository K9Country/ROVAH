-- Per-dog attestation only. ROVAH does not store vaccination records or images.
alter table public.dog_profiles
  add column if not exists health_vaccination_certified_at timestamptz,
  add column if not exists health_vaccination_policy_version text;

alter table public.booking_dogs
  add column if not exists health_vaccination_certified boolean not null default false,
  add column if not exists health_vaccination_certified_at timestamptz,
  add column if not exists health_vaccination_policy_version text;

-- Snapshot the attestation state at the time of booking so hosts can review it
-- even if the guest later edits the dog profile.
create or replace function public.snapshot_booking_dog()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select
    dog.name,
    dog.breed,
    dog.size,
    dog.behavior_traits,
    dog.health_vaccination_certified_at is not null
      and dog.health_vaccination_policy_version = '2026-08-23',
    dog.health_vaccination_certified_at,
    dog.health_vaccination_policy_version
  into
    new.name,
    new.breed,
    new.size,
    new.behavior_traits,
    new.health_vaccination_certified,
    new.health_vaccination_certified_at,
    new.health_vaccination_policy_version
  from public.dog_profiles as dog
  where dog.id = new.dog_profile_id
    and dog.user_id = (select auth.uid());

  if not found then
    raise exception 'Selected dog profile is unavailable';
  end if;

  return new;
end;
$$;
