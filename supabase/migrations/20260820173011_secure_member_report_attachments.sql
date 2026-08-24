drop policy "Members can view their own report attachments"
on public.member_report_attachments;

drop policy "Members can add their own report attachments"
on public.member_report_attachments;

drop policy "Members can remove their own report attachments"
on public.member_report_attachments;

create policy "Members can view their own report attachments"
on public.member_report_attachments
for select
to authenticated
using (
  reporter_id = (select auth.uid())
  and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
);

create policy "Members can add their own report attachments"
on public.member_report_attachments
for insert
to authenticated
with check (
  reporter_id = (select auth.uid())
  and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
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
using (
  reporter_id = (select auth.uid())
  and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
);

drop policy "Members upload their own report attachments"
on storage.objects;

drop policy "Members view their own report attachments"
on storage.objects;

drop policy "Members delete their own report attachments"
on storage.objects;

create policy "Members upload their own report attachments"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'member-report-attachments'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
);

create policy "Members view their own report attachments"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'member-report-attachments'
  and owner_id = (select auth.uid()::text)
  and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
);

create policy "Members delete their own report attachments"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'member-report-attachments'
  and owner_id = (select auth.uid()::text)
  and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
);
