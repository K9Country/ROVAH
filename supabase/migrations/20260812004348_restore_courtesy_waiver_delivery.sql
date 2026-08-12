-- A host can send a Courtesy Waiver to a member in an existing conversation,
-- even if the member has not finished their booking profile yet. The booking
-- workflow remains responsible for requiring a completed profile before a
-- waiver can be redeemed.
--
-- The waiver itself is always one complimentary hour, expires in seven days,
-- and remains limited to one waiver per member in any rolling seven-day period.
-- Sending it also creates an in-app conversation message, which activates the
-- existing SMS-or-email notification trigger for the recipient.

create or replace function public.issue_courtesy_visit(
  p_property_id uuid,
  p_member_id uuid,
  p_hours numeric,
  p_expires_at date default null,
  p_note text default null
)
returns public.courtesy_visit_credits
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_credit public.courtesy_visit_credits;
  conversation_id uuid;
  property_name text;
begin
  if (select auth.uid()) is null
    or coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'true' then
    raise exception 'A permanent host account is required';
  end if;

  select name into property_name
  from public.properties
  where id = p_property_id
    and host_id = (select auth.uid());

  if property_name is null then
    raise exception 'Only this property''s host can issue a Courtesy Waiver';
  end if;

  -- The offer must be sent only to a guest with an existing conversation for
  -- this exact site. This prevents hosts from issuing unsolicited offers.
  select id into conversation_id
  from public.property_conversations
  where property_id = p_property_id
    and guest_id = p_member_id
    and host_id = (select auth.uid());

  if conversation_id is null then
    raise exception 'Courtesy Waivers can only be issued from an existing guest conversation for this site';
  end if;

  if p_hours is distinct from 1 then
    raise exception 'A Courtesy Waiver always covers exactly one hour';
  end if;

  -- Serialize issuance for this member across every host and property.
  perform pg_advisory_xact_lock(hashtextextended(p_member_id::text, 0));

  if exists (
    select 1
    from public.courtesy_visit_credits as credit
    where credit.member_id = p_member_id
      and credit.created_at > now() - interval '7 days'
  ) then
    raise exception 'This member has already received a Courtesy Waiver within the last seven days';
  end if;

  insert into public.courtesy_visit_credits (
    property_id, member_id, issued_by, initial_hours, remaining_hours, expires_at, note
  ) values (
    p_property_id, p_member_id, (select auth.uid()), 1, 1,
    now() + interval '7 days', nullif(btrim(p_note), '')
  ) returning * into created_credit;

  -- A new message should restore a conversation the host or guest previously
  -- hid, so the actual waiver is visible on both sides immediately.
  update public.property_conversations
  set guest_hidden_at = null,
      host_hidden_at = null
  where id = conversation_id;

  insert into public.property_messages (conversation_id, sender_id, message_text)
  values (
    conversation_id,
    (select auth.uid()),
    format(
      'Courtesy Waiver issued for %s. You have one complimentary hour for a visit with every dog you select. It can be used once through %s.%s',
      property_name,
      to_char(created_credit.expires_at, 'FMMonth FMDD, YYYY'),
      case
        when created_credit.note is null then ''
        else E'\n\nNote from your host: ' || created_credit.note
      end
    )
  );

  return created_credit;
end;
$$;

revoke all on function public.issue_courtesy_visit(uuid, uuid, numeric, date, text) from public, anon, authenticated;
grant execute on function public.issue_courtesy_visit(uuid, uuid, numeric, date, text) to authenticated;
