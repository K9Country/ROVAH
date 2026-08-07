alter table public.booking_reviews add column property_id uuid references public.properties(id) on delete cascade;
update public.booking_reviews review set property_id = booking.property_id from public.bookings booking where booking.id = review.booking_id and review.property_id is null;
alter table public.booking_reviews alter column property_id set not null;
create index booking_reviews_property_created_at_idx on public.booking_reviews (property_id, created_at desc);
drop policy "Guests can review hosts after completed visits" on public.booking_reviews;
drop policy "Hosts can review guests after completed visits" on public.booking_reviews;
create policy "Guests can review hosts after completed visits" on public.booking_reviews for insert to authenticated with check (reviewer_id = (select auth.uid()) and review_type = 'guest_to_host' and exists (select 1 from public.bookings b join public.properties p on p.id = b.property_id where b.id = booking_id and b.property_id = property_id and b.guest_id = (select auth.uid()) and p.host_id = reviewee_id and b.status = 'confirmed' and b.end_at <= now()));
create policy "Hosts can review guests after completed visits" on public.booking_reviews for insert to authenticated with check (reviewer_id = (select auth.uid()) and review_type = 'host_to_guest' and exists (select 1 from public.bookings b join public.properties p on p.id = b.property_id where b.id = booking_id and b.property_id = property_id and p.host_id = (select auth.uid()) and b.guest_id = reviewee_id and b.status = 'confirmed' and b.end_at <= now()));;
