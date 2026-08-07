create policy "Hosts can start conversations with confirmed reservation guests"
on public.property_conversations
for insert
to authenticated
with check (
  host_id = (select auth.uid())
  and exists (
    select 1
    from public.bookings
    join public.properties on properties.id = bookings.property_id
    where bookings.property_id = property_conversations.property_id
      and bookings.guest_id = property_conversations.guest_id
      and bookings.status = 'confirmed'
      and properties.host_id = (select auth.uid())
  )
);;
