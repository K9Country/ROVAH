alter table public.properties
  add column if not exists site_address text not null default '';;
