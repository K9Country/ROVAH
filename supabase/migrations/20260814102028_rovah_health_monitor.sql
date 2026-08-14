create table if not exists public.rovah_health_monitor_state (
  monitor_key text primary key,
  consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  incident_open boolean not null default false,
  last_error text,
  last_checked_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.rovah_health_monitor_state enable row level security;
revoke all on table public.rovah_health_monitor_state from anon, authenticated;
grant select, insert, update, delete on table public.rovah_health_monitor_state to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'monitor-rovah-production') then
    perform cron.unschedule('monitor-rovah-production');
  end if;

  perform cron.schedule(
    'monitor-rovah-production',
    '*/5 * * * *',
    $job$
      select net.http_post(
        url := 'https://yxxqazikrqweowtkeirr.supabase.co/functions/v1/monitor-rovah-production',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-health-monitor-secret', (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'payout_runner_secret'
          )
        ),
        body := '{}'::jsonb
      )
      where exists (
        select 1 from vault.decrypted_secrets where name = 'payout_runner_secret'
      );
    $job$
  );
end $$;
