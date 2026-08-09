create table if not exists public.member_search_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  selected_amenities text[] not null default '{}',
  requires_full_fence boolean not null default false,
  minimum_fence_height smallint not null default 0 check (minimum_fence_height between 0 and 12),
  minimum_acreage numeric(6, 2) not null default 0 check (minimum_acreage >= 0),
  maximum_hourly_rate numeric(10, 2) not null default 0 check (maximum_hourly_rate >= 0),
  minimum_rating numeric(2, 1) not null default 0 check (minimum_rating between 0 and 5),
  updated_at timestamptz not null default now()
);

alter table public.member_search_preferences enable row level security;

drop policy if exists "Members can read their search preferences" on public.member_search_preferences;
create policy "Members can read their search preferences"
on public.member_search_preferences for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Members can create their search preferences" on public.member_search_preferences;
create policy "Members can create their search preferences"
on public.member_search_preferences for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Members can update their search preferences" on public.member_search_preferences;
create policy "Members can update their search preferences"
on public.member_search_preferences for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update on public.member_search_preferences to authenticated;
