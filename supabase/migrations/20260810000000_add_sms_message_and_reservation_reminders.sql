-- A message always remains in the ROVAH messenger. This asynchronous hook sends
-- an opt-in SMS alert to the recipient without putting conversation contents in
-- a text message. Delivery failures never prevent the in-app message from saving.
create or replace function private.notify_property_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  perform net.http_post(
    url := 'https://yxxqazikrqweowtkeirr.supabase.co/functions/v1/notify-app-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-automated-message-secret', (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'payout_runner_secret'
      )
    ),
    body := jsonb_build_object('type', 'message_created', 'resourceId', new.id)
  )
  where exists (
    select 1 from vault.decrypted_secrets where name = 'payout_runner_secret'
  );
  return new;
end;
$$;

drop trigger if exists notify_property_message_recipient on public.property_messages;
create trigger notify_property_message_recipient
after insert on public.property_messages
for each row execute function private.notify_property_message_recipient();

-- Run every five minutes. The Edge Function checks the 50-70 minute window,
-- so a confirmed visit receives one reminder per opted-in participant.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'notify-reservation-reminders') then
    perform cron.unschedule('notify-reservation-reminders');
  end if;

  perform cron.schedule(
    'notify-reservation-reminders',
    '*/5 * * * *',
    $job$
      select net.http_post(
        url := 'https://yxxqazikrqweowtkeirr.supabase.co/functions/v1/notify-reservation-reminders',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-payment-capture-secret', (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'payout_runner_secret'
          )
        ),
        body := jsonb_build_object('scheduled_at', now())
      )
      where exists (
        select 1 from vault.decrypted_secrets where name = 'payout_runner_secret'
      );
    $job$
  );
end $$;
