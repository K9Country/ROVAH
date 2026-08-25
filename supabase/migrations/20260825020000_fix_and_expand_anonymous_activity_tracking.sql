-- Keep anonymous analytics private: no browser role can read activity rows directly.
create table if not exists public.site_activity_events (
  id bigint generated always as identity primary key,
  visitor_id uuid not null,
  event_type text not null check (event_type in ('page_view', 'click')),
  page text not null check (char_length(page) between 1 and 200 and left(page, 1) = '/'),
  interaction text null check (interaction is null or interaction ~ '^[a-z0-9_.:-]{1,64}$'),
  occurred_at timestamptz not null default now(),
  occurred_on date not null default (timezone('utc', now()))::date
);

create index if not exists site_activity_events_occurred_on_idx
  on public.site_activity_events (occurred_on desc, event_type);
create index if not exists site_activity_events_page_idx
  on public.site_activity_events (page, occurred_at desc);

alter table public.site_activity_events enable row level security;
revoke all on public.site_activity_events from anon, authenticated;

-- This function performs only validation and an insert. It returns no visitor data.
create or replace function public.record_site_activity(
  p_visitor_id uuid,
  p_event_type text,
  p_page text,
  p_interaction text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_event_type not in ('page_view', 'click') then
    raise exception 'Unsupported analytics event type';
  end if;

  if p_page is null or char_length(p_page) > 200 or left(p_page, 1) <> '/' then
    raise exception 'Invalid analytics page';
  end if;

  if p_interaction is not null and (char_length(p_interaction) > 64 or p_interaction !~ '^[a-z0-9_.:-]{1,64}$') then
    raise exception 'Invalid analytics interaction';
  end if;

  insert into public.site_activity_events (visitor_id, event_type, page, interaction)
  values (p_visitor_id, p_event_type, p_page, p_interaction);
end;
$$;

revoke all on function public.record_site_activity(uuid, text, text, text) from public;
grant execute on function public.record_site_activity(uuid, text, text, text) to anon, authenticated;

-- The prior function used an upsert under RLS, which fails because no read policy
-- is intentionally available. Running this narrow dedupe insert as the function
-- owner preserves privacy while allowing anonymous and signed-in browser visits.
create or replace function public.record_site_visit(p_visitor_id uuid)
returns void
language plpgsql
security definer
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
