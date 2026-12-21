-- Run as the database owner in the dedicated shop database.
-- The role change is local to this transaction. Never retrieve real product rows.
begin;
do $test$
declare
  t text;
  r text;
begin
  foreach r in array array['anon','authenticated'] loop
    execute format('set local role %I',r);
    if (select count(*) from public.departments) <> 11 then
      raise exception 'Unexpected department list for %',r;
    end if;
    foreach t in array array['manufacturers','evidence','products','product_reviews',
        'partnerships','offers','qualified_offers','build_history','recalls'] loop
      begin
        execute format('select 1 from public.%I limit 1',t);
        raise exception 'Unexpected read access for % on %',r,t;
      exception when insufficient_privilege then null;
      end;
      if has_table_privilege(current_user,format('public.%I',t),'INSERT,UPDATE,DELETE,TRUNCATE') then
        raise exception 'Unexpected write access for % on %',r,t;
      end if;
    end loop;
    reset role;
  end loop;
end $test$;
select 'Private access checks passed' as result;
rollback;
