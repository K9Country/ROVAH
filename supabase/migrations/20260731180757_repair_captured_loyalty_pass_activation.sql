create or replace function public.activate_member_loyalty_pass_after_payment(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  booking_record public.bookings;
  offer_record public.loyalty_pass_offers;
begin
  select * into booking_record from public.bookings where id = p_booking_id;
  if booking_record.loyalty_pass_offer_id is null then return; end if;

  select * into offer_record from public.loyalty_pass_offers where id = booking_record.loyalty_pass_offer_id;
  if offer_record.id is null then return; end if;

  insert into public.member_loyalty_passes (
    member_id, property_id, loyalty_pass_offer_id, purchase_booking_id,
    credit_hours_total, credit_hours_remaining, purchase_price, status,
    activated_at, expires_at
  )
  select booking_record.guest_id, booking_record.property_id, offer_record.id, booking_record.id,
    offer_record.credit_count, offer_record.credit_count, offer_record.package_price, 'active',
    now(), now() + make_interval(months => offer_record.duration_months)
  where not exists (
    select 1 from public.member_loyalty_passes pass
    where pass.purchase_booking_id = p_booking_id
  );

  update public.member_loyalty_passes as pass
  set status = case when pass.credit_hours_remaining = 0 then 'exhausted' else 'active' end,
    activated_at = coalesce(pass.activated_at, now()),
    expires_at = coalesce(pass.expires_at, now() + make_interval(months => offer_record.duration_months)),
    updated_at = now()
  where pass.purchase_booking_id = p_booking_id
    and pass.loyalty_pass_offer_id = offer_record.id
    and pass.status = 'payment_pending';
end;
$$;;
