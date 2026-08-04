-- Persist each host's chosen management site across refreshes and devices.
-- The foreign key clears this preference automatically if that site is removed.
alter table public.host_profiles
  add column if not exists active_property_id uuid
    references public.properties(id) on delete set null;

-- Hosts may update only their own row under the existing RLS policy, and only
-- this preference column is added to their allowed update surface.
grant update (active_property_id)
  on public.host_profiles to authenticated;
