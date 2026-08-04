do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'property_availability'
  ) then
    alter publication supabase_realtime add table public.property_availability;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'property_date_availability'
  ) then
    alter publication supabase_realtime add table public.property_date_availability;
  end if;

end $$;
