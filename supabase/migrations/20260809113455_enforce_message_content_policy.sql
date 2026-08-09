-- Keep conversations on ROVAH. Client-side validation improves the experience,
-- while this trigger prevents an old or modified client from bypassing it.
create or replace function private.enforce_property_message_content_policy()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.message_text is null then
    return new;
  end if;

  if new.message_text ~* '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]][[:alpha:]][[:alpha:]]*'
    or new.message_text ~* '(http://|https://|www[.])[^[:space:]]+'
    or new.message_text ~ '(^|[^0-9])([+]?1[ .-]?)?[(]?[0-9][0-9][0-9][)]?[ .-]?[0-9][0-9][0-9][ .-]?[0-9][0-9][0-9][0-9]([^0-9]|$)'
    or new.message_text ~* '(^|[^[:alnum:]])[0-9]{1,6}[[:space:]]+([[:alnum:].''-]+[[:space:]]+){0,4}(street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|circle|cir|parkway|pkwy|place|pl|way|highway|hwy|trail|trl)([[:space:],.#]|$)'
  then
    raise exception 'This message cannot be sent. Please keep communication in ROVAH.';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_property_message_content_policy on public.property_messages;
create trigger enforce_property_message_content_policy
before insert or update of message_text on public.property_messages
for each row execute function private.enforce_property_message_content_policy();
