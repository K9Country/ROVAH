create table public.property_search_details (
  property_id uuid primary key references public.properties(id) on delete cascade,
  max_dogs_per_booking smallint check (max_dogs_per_booking between 1 and 20),
  other_dogs_exposure text not null default 'not_listed'
    check (other_dogs_exposure in ('not_listed', 'rarely', 'sometimes', 'often')),
  other_people_exposure text not null default 'not_listed'
    check (other_people_exposure in ('not_listed', 'rarely', 'sometimes', 'often')),
  other_animals_exposure text not null default 'not_listed'
    check (other_animals_exposure in ('not_listed', 'rarely', 'sometimes', 'often')),
  has_lighting boolean not null default false,
  is_pesticide_free boolean not null default false,
  has_rain_shelter boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.property_search_details enable row level security;

create policy "Hosts manage their property search details"
on public.property_search_details for all to authenticated
using (
  exists (
    select 1 from public.properties
    where properties.id = property_search_details.property_id
      and properties.host_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.properties
    where properties.id = property_search_details.property_id
      and properties.host_id = (select auth.uid())
  )
);

create policy "Guests can view published property search details"
on public.property_search_details for select to authenticated
using (
  exists (
    select 1 from public.properties
    where properties.id = property_search_details.property_id
      and properties.is_published = true
  )
);

grant select, insert, update, delete on public.property_search_details to authenticated;
