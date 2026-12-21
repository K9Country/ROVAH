-- Run in the dedicated shop project. The inner transaction always rolls back.
do $test$
declare
  maker uuid := gen_random_uuid();
  item uuid := gen_random_uuid();
  partner uuid := gen_random_uuid();
  offer uuid := gen_random_uuid();
begin
  if to_regclass('public.qualified_offers') is null then
    raise exception 'Missing shop view';
  end if;
  begin
    insert into public.manufacturers(id,name) values(maker,'QA '||maker);
    insert into public.products(id,manufacturer_id,department_slug,sku,name)
      values(item,maker,'toys-enrichment','TEST-ONLY','Test only');
    insert into public.partnerships(id,manufacturer_id,channel,status,approved_at)
      values(partner,maker,'affiliate','approved',now());
    insert into public.offers(id,product_id,partnership_id,destination_url,image_url,publication_requested)
      values(offer,item,partner,'https://example.invalid/product','https://example.invalid/image',true);
    insert into public.product_reviews(product_id,origin_verified,domestic_fulfillment_verified,
        quality_verified,safety_verified,image_rights_verified,recall_checked_at,recall_clear,reviewed_at,reviewer)
      values(item,true,true,true,true,true,now(),true,now(),'test');
    insert into public.evidence(product_id,kind,source_url,verified_at)
      select item,k,'https://example.invalid/evidence',now() from unnest(array['origin','fulfillment','quality','safety','image_rights']) k;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Incomplete evidence passed'; end if;
    insert into public.evidence(product_id,kind,source_url,verified_at) values(item,'recall','https://example.invalid/recall',now());
    if not exists(select from public.qualified_offers where id=offer) then raise exception 'Complete affiliate failed'; end if;
    update public.products set sku='  Candidate:testing' where id=item;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Temporary SKU passed'; end if;
    update public.products set sku='   ' where id=item;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Blank SKU passed'; end if;
    update public.products set sku='TEST-ONLY' where id=item;
    update public.product_reviews set recall_checked_at=now()-interval '8 days' where product_id=item;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Stale review passed'; end if;
    update public.product_reviews set recall_checked_at=now() where product_id=item;
    update public.product_reviews set reviewer='  ' where product_id=item;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Blank product reviewer passed'; end if;
    update public.product_reviews set reviewer='test',reviewed_at=now()+interval '1 day' where product_id=item;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Future review passed'; end if;
    update public.product_reviews set reviewed_at=now() where product_id=item;
    update public.partnerships set approved_at=now()+interval '1 day' where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Future approval passed'; end if;
    update public.partnerships set approved_at=now() where id=partner;
    update public.evidence set verified_at=now()+interval '1 day' where product_id=item and kind='origin';
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Future evidence passed'; end if;
    update public.evidence set verified_at=now() where product_id=item;
    if not exists(select from public.qualified_offers where id=offer) then raise exception 'Restored affiliate failed'; end if;
    update public.partnerships set status='suspended' where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Suspended partner passed'; end if;
    update public.partnerships set status='approved',channel='dropship' where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Unpriced dropship passed'; end if;
    update public.offers set price_cents=100 where id=offer;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Missing terms passed'; end if;
    update public.partnerships set fulfillment_reviewer='test',fulfillment_reviewed_at=now(),
      fulfillment_terms_ref='fixture',supplier_handles_returns=true,no_inventory_commitment=true where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Non-blind shipping passed'; end if;
    update public.partnerships set blind_shipping_verified=true,supplier_handles_returns=false where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Owner-managed returns passed'; end if;
    update public.partnerships set supplier_handles_returns=true,no_inventory_commitment=false where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Stock commitment passed'; end if;
    update public.partnerships set no_inventory_commitment=true,fulfillment_terms_ref='  ' where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Blank contract reference passed'; end if;
    update public.partnerships set fulfillment_terms_ref='fixture',fulfillment_reviewed_at=now()+interval '1 day' where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Future terms passed'; end if;
    update public.partnerships set fulfillment_reviewed_at=now(),fulfillment_reviewer=' ' where id=partner;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Missing reviewer passed'; end if;
    update public.partnerships set fulfillment_reviewer='test',approved_at=now() where id=partner;
    update public.offers set price_cents=0 where id=offer;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Zero-priced dropship passed'; end if;
    update public.offers set price_cents=100 where id=offer;
    if not exists(select from public.qualified_offers where id=offer) then raise exception 'Complete dropship failed'; end if;
    update public.offers set publication_requested=false where id=offer;
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Hidden offer passed'; end if;
    update public.offers set publication_requested=true where id=offer;
    insert into public.recalls(product_id,source_url,active) values(item,'https://example.invalid/recall',true);
    if exists(select from public.qualified_offers where id=offer) then raise exception 'Active recall passed'; end if;
    raise exception using errcode='Z9001', message='Rollback test records';
  exception when sqlstate 'Z9001' then null;
  end;
  if exists(select from public.manufacturers where id=maker) then raise exception 'Fixture survived'; end if;
end $test$;
select 'All assertions passed' as gate_test, count(*) as live_count from public.qualified_offers;
