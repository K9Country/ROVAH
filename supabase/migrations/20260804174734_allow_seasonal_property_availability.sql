create extension if not exists btree_gist;

alter table public.property_availability
  drop constraint if exists property_availability_property_id_day_of_week_key;

alter table public.property_availability
  add constraint property_availability_no_overlapping_seasons
  exclude using gist (
    property_id with =,
    day_of_week with =,
    daterange(
      coalesce(starts_on, '-infinity'::date),
      coalesce(ends_on, 'infinity'::date),
      '[]'
    ) with &&
  );

create index if not exists property_availability_property_day_range_index
  on public.property_availability (property_id, day_of_week, starts_on, ends_on);
