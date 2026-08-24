drop policy if exists "Visitors can record anonymous site visits" on public.site_visit_events;

create policy "Visitors can record anonymous site visits"
on public.site_visit_events
for insert
to anon, authenticated
with check (true);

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
