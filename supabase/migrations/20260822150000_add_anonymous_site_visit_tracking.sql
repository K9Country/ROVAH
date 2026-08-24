-- Privacy-preserving website visit measurement.
-- A browser keeps a random UUID locally; this table stores no name, email,
-- IP address, location, user agent, or route information.
create table if not exists public.site_visit_events (
  visitor_id uuid not null,
  visited_on date not null default (timezone('utc', now()))::date,
  first_seen_at timestamptz not null default now(),
  primary key (visitor_id, visited_on)
);

create index if not exists site_visit_events_visited_on_idx
  on public.site_visit_events (visited_on desc);

alter table public.site_visit_events enable row level security;

-- Visitors can write one opaque event, but the table has no read policy.
-- Browser code uses the function below so the write shape stays consistent.
create policy "Visitors can record anonymous site visits"
on public.site_visit_events
for insert
to anon, authenticated
with check (true);

-- No public role can read visitor IDs or analytics rows through the Data API.
create or replace function public.record_site_visit(p_visitor_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.site_visit_events (visitor_id)
  values (p_visitor_id)
  on conflict (visitor_id, visited_on) do nothing;
end;
$$;

revoke all on function public.record_site_visit(uuid) from public;
grant execute on function public.record_site_visit(uuid) to anon, authenticated;
