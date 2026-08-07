-- Apply the same rolling one-hour advance-notice rule on the server that the
-- guest calendar displays. This prevents a stale client or direct API request
-- from creating a last-minute reservation.
create or replace function public.prevent_past_reservation_start()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.start_at < now() + interval '1 hour' then
    raise exception 'Reservations require at least one hour of advance notice.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;
