select
  (select count(*) from public.property_conversations) as conversations,
  (select count(*) from public.property_conversations where guest_hidden_at is not null) as guest_hidden,
  (select count(*) from public.property_conversations where host_hidden_at is not null) as host_hidden,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'property_conversations' and policyname = 'Conversation participants can hide their conversations') as hide_policy,
  (select count(*) from information_schema.column_privileges where table_schema = 'public' and table_name = 'property_conversations' and grantee = 'authenticated' and privilege_type = 'UPDATE' and column_name = 'guest_hidden_at') as guest_update_grant,
  (select count(*) from information_schema.column_privileges where table_schema = 'public' and table_name = 'property_conversations' and grantee = 'authenticated' and privilege_type = 'UPDATE' and column_name = 'host_hidden_at') as host_update_grant,
  (select count(*) from pg_trigger where tgrelid = 'public.property_conversations'::regclass and tgname = 'enforce_property_conversation_visibility_update' and not tgisinternal) as visibility_trigger;
