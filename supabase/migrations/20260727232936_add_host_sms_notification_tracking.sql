alter table public.bookings
  add column if not exists host_sms_notified_at timestamptz,
  add column if not exists host_sms_notification_claimed_at timestamptz;;
