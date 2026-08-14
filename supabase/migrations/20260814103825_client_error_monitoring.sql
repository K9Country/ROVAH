create table public.rovah_client_error_alerts (
  fingerprint text primary key,
  kind text not null,
  page text not null,
  message text not null,
  last_seen_at timestamptz not null default now(),
  last_alerted_at timestamptz
);

alter table public.rovah_client_error_alerts enable row level security;
revoke all on table public.rovah_client_error_alerts from anon, authenticated;
grant select, insert, update, delete on table public.rovah_client_error_alerts to service_role;
