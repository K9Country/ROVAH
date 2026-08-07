alter table public.bookings
  alter column status set default 'payment_pending';

alter table public.host_payouts
  drop constraint if exists host_payouts_reconciles;

alter table public.host_payouts
  add constraint host_payouts_reconciles
  check (gross_amount = platform_fee_amount + stripe_processing_fee_amount + payout_amount);;
