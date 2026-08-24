create table public.member_report_attachments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.member_reports(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) between 1 and 512),
  sort_order smallint not null check (sort_order between 0 and 4),
  created_at timestamptz not null default now(),
  unique (report_id, sort_order)
);

alter table public.member_report_attachments enable row level security;

create policy "Members can view their own report attachments"
on public.member_report_attachments
for select
to authenticated
using (reporter_id = (select auth.uid()));

create policy "Members can add their own report attachments"
on public.member_report_attachments
for insert
to authenticated
with check (
  reporter_id = (select auth.uid())
  and exists (
    select 1
    from public.member_reports
    where member_reports.id = report_id
      and member_reports.reporter_id = (select auth.uid())
  )
);

create policy "Members can remove their own report attachments"
on public.member_report_attachments
for delete
to authenticated
using (reporter_id = (select auth.uid()));

grant select, insert, delete on public.member_report_attachments to authenticated;

create function public.enforce_member_report_attachment_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.member_report_attachments
    where report_id = new.report_id
  ) >= 5 then
    raise exception 'A private report can include at most five attachments';
  end if;

  return new;
end;
$$;

create trigger member_report_attachments_limit
before insert on public.member_report_attachments
for each row
execute function public.enforce_member_report_attachment_limit();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'member-report-attachments',
  'member-report-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy "Members upload their own report attachments"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'member-report-attachments'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Members view their own report attachments"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'member-report-attachments'
  and owner_id = (select auth.uid()::text)
);

create policy "Members delete their own report attachments"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'member-report-attachments'
  and owner_id = (select auth.uid()::text)
);
