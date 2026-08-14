create table public.rovah_synthetic_auth_accounts (
  monitor_key text primary key,
  account_type text not null check (account_type in ('member', 'host')),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table public.rovah_synthetic_auth_monitor_state (
  monitor_key text primary key,
  consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  incident_open boolean not null default false,
  last_error text,
  last_checked_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.rovah_synthetic_auth_accounts enable row level security;
alter table public.rovah_synthetic_auth_monitor_state enable row level security;
revoke all on table public.rovah_synthetic_auth_accounts from anon, authenticated;
revoke all on table public.rovah_synthetic_auth_monitor_state from anon, authenticated;
grant select, insert, update, delete on table public.rovah_synthetic_auth_accounts to service_role;
grant select, insert, update, delete on table public.rovah_synthetic_auth_monitor_state to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'monitor-rovah-auth') then
    perform cron.unschedule('monitor-rovah-auth');
  end if;

  perform cron.schedule(
    'monitor-rovah-auth',
    '*/10 * * * *',
    $job$
      select net.http_post(
        url := 'https://yxxqazikrqweowtkeirr.supabase.co/functions/v1/monitor-rovah-auth',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-health-monitor-secret', (
            select decrypted_secret from vault.decrypted_secrets where name = 'payout_runner_secret'
          )
        ),
        body := '{}'::jsonb
      )
      where exists (select 1 from vault.decrypted_secrets where name = 'payout_runner_secret');
    $job$
  );
end $$;
