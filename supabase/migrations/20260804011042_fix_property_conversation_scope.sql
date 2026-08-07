-- Conversations are scoped to a particular site. A host may legitimately
-- have separate conversations with the same member at two different sites.
alter table public.property_conversations
  drop constraint if exists property_conversations_host_id_guest_id_key;

alter table public.property_conversations
  add constraint property_conversations_property_id_guest_id_key
  unique (property_id, guest_id);
