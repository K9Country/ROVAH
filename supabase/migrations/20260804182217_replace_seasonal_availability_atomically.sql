create or replace function public.replace_property_seasonal_availability(
  p_property_id uuid,
  p_days smallint[],
  p_start_time time,
  p_end_time time,
  p_starts_on date,
  p_ends_on date
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  existing_slot public.property_availability%rowtype;
  schedule_day smallint;
begin
  if p_start_time >= p_end_time then
    raise exception 'Opening time must be earlier than closing time.';
  end if;

  if p_starts_on is not null and p_ends_on is not null and p_starts_on > p_ends_on then
    raise exception 'Beginning date must be on or before ending date.';
  end if;

  if not exists (
    select 1
    from public.properties
    where id = p_property_id
      and host_id = (select auth.uid())
  ) then
    raise exception 'You can only update availability for your own site.';
  end if;

  for existing_slot in
    delete from public.property_availability
    where property_id = p_property_id
    returning *
  loop
    if existing_slot.day_of_week = any (p_days)
       and (existing_slot.ends_on is null or p_starts_on is null or existing_slot.ends_on >= p_starts_on)
       and (p_ends_on is null or existing_slot.starts_on is null or p_ends_on >= existing_slot.starts_on) then
      if p_starts_on is not null
         and (existing_slot.starts_on is null or existing_slot.starts_on < p_starts_on) then
        insert into public.property_availability (
          property_id, day_of_week, start_time, end_time, starts_on, ends_on
        ) values (
          p_property_id, existing_slot.day_of_week, existing_slot.start_time, existing_slot.end_time,
          existing_slot.starts_on, p_starts_on - 1
        );
      end if;

      if p_ends_on is not null
         and (existing_slot.ends_on is null or existing_slot.ends_on > p_ends_on) then
        insert into public.property_availability (
          property_id, day_of_week, start_time, end_time, starts_on, ends_on
        ) values (
          p_property_id, existing_slot.day_of_week, existing_slot.start_time, existing_slot.end_time,
          p_ends_on + 1, existing_slot.ends_on
        );
      end if;
    else
      insert into public.property_availability (
        property_id, day_of_week, start_time, end_time, starts_on, ends_on
      ) values (
        existing_slot.property_id, existing_slot.day_of_week, existing_slot.start_time, existing_slot.end_time,
        existing_slot.starts_on, existing_slot.ends_on
      );
    end if;
  end loop;

  foreach schedule_day in array p_days loop
    insert into public.property_availability (
      property_id, day_of_week, start_time, end_time, starts_on, ends_on
    ) values (
      p_property_id, schedule_day, p_start_time, p_end_time, p_starts_on, p_ends_on
    );
  end loop;
end;
$$;

revoke all on function public.replace_property_seasonal_availability(uuid, smallint[], time, time, date, date) from public;
grant execute on function public.replace_property_seasonal_availability(uuid, smallint[], time, time, date, date) to authenticated;
