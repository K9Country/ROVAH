-- Keep one conversation per guest and host, regardless of which site opened it.
-- Existing messages are retained by moving them into the oldest thread first.
with ranked_conversations as (
  select id, first_value(id) over (partition by guest_id, host_id order by created_at, id) as canonical_id
  from public.property_conversations
), duplicate_conversations as (
  select id, canonical_id from ranked_conversations where id <> canonical_id
)
update public.property_messages as message
set conversation_id = duplicate_conversations.canonical_id
from duplicate_conversations
where message.conversation_id = duplicate_conversations.id;

with ranked_conversations as (
  select id, first_value(id) over (partition by guest_id, host_id order by created_at, id) as canonical_id
  from public.property_conversations
)
delete from public.property_conversations as conversation
using ranked_conversations
where conversation.id = ranked_conversations.id
  and ranked_conversations.id <> ranked_conversations.canonical_id;

alter table public.property_conversations
  drop constraint if exists property_conversations_property_id_guest_id_key;

alter table public.property_conversations
  add constraint property_conversations_host_id_guest_id_key unique (host_id, guest_id);

create index if not exists property_conversations_host_guest_index
  on public.property_conversations (host_id, guest_id);

-- Hiding is per participant. It never deletes the other participant's history.
alter table public.property_conversations
  add column if not exists guest_hidden_at timestamptz,
  add column if not exists host_hidden_at timestamptz;

drop policy if exists "Conversation participants can delete their conversations" on public.property_conversations;
revoke delete on table public.property_conversations from authenticated;

revoke update on table public.property_conversations from authenticated;
grant update (guest_hidden_at, host_hidden_at) on table public.property_conversations to authenticated;

drop policy if exists "Conversation participants can hide their conversations" on public.property_conversations;
create policy "Conversation participants can hide their conversations"
on public.property_conversations
for update to authenticated
using (guest_id = (select auth.uid()) or host_id = (select auth.uid()))
with check (guest_id = (select auth.uid()) or host_id = (select auth.uid()));

create or replace function private.enforce_property_conversation_visibility_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if auth.uid() is null or (auth.uid() <> old.guest_id and auth.uid() <> old.host_id) then
    raise exception 'Only conversation participants may update visibility';
  end if;
  if auth.uid() = old.guest_id and new.host_hidden_at is distinct from old.host_hidden_at then
    raise exception 'A guest may only change their own conversation visibility';
  end if;
  if auth.uid() = old.host_id and new.guest_hidden_at is distinct from old.guest_hidden_at then
    raise exception 'A host may only change their own conversation visibility';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_property_conversation_visibility_update on public.property_conversations;
create trigger enforce_property_conversation_visibility_update
before update on public.property_conversations
for each row execute function private.enforce_property_conversation_visibility_update();

create or replace function private.restore_property_conversation_visibility()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  update public.property_conversations
  set guest_hidden_at = null, host_hidden_at = null
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists restore_property_conversation_visibility on public.property_messages;
create trigger restore_property_conversation_visibility
after insert on public.property_messages
for each row execute function private.restore_property_conversation_visibility();
