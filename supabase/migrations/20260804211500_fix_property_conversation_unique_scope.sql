-- A conversation belongs to one guest at one property.  The welcome-message
-- confirmation trigger upserts on this pair, so the matching uniqueness rule
-- must exist.  The old host/guest rule also prevented a guest from having a
-- separate conversation for a host's second property.
alter table public.property_conversations
  drop constraint if exists property_conversations_host_id_guest_id_key;

alter table public.property_conversations
  add constraint property_conversations_property_id_guest_id_key
  unique (property_id, guest_id);
