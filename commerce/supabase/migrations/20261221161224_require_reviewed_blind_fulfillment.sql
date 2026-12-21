do $$ begin if md5(pg_get_viewdef('public.qualified_offers'::regclass)) <> '9ac91f9343e62198ec4d96be07d5323d' then raise exception 'Shop view changed since preflight'; end if; end $$;
-- Dedicated commerce database only. Existing agreements default to ineligible for dropshipping.
alter table public.partnerships
  add column blind_shipping_verified boolean not null default false,
  add column supplier_handles_returns boolean not null default false,
  add column no_inventory_commitment boolean not null default false,
  add column fulfillment_terms_ref text,
  add column fulfillment_reviewed_at timestamptz,
  add column fulfillment_reviewer text;

comment on column public.partnerships.blind_shipping_verified is
  'Written agreement confirms supplier stores, picks, packs and ships directly to customers without third-party branding or pricing inserts.';
comment on column public.partnerships.supplier_handles_returns is
  'Returns go to the supplier or its processor. No physical handling by ROVAH.';
comment on column public.partnerships.no_inventory_commitment is
  'No prepaid stock, minimum purchase or inventory storage requirement.';
comment on column public.partnerships.fulfillment_terms_ref is
  'Internal reference to the approved agreement for this supplier. Keep credentials and signed links out.';

create or replace view public.qualified_offers with (security_invoker = true) as
select o.id, p.name, p.description, p.department_slug, m.name as manufacturer,
       o.destination_url, o.price_cents, o.image_url, a.channel
from public.offers o
join public.products p on p.id = o.product_id
join public.manufacturers m on m.id = p.manufacturer_id
join public.partnerships a on a.id = o.partnership_id and a.manufacturer_id = p.manufacturer_id
join public.product_reviews r on r.product_id = p.id
where o.publication_requested
  and p.sku ~ '[^[:space:]]'
  and p.sku !~* '^[[:space:]]*candidate[[:space:]]*:'
  and a.status = 'approved' and a.approved_at is not null
  and o.destination_url like 'https://%' and o.image_url like 'https://%'
  and (a.channel = 'affiliate' or (
        a.channel = 'dropship' and o.price_cents > 0
        and a.blind_shipping_verified and a.supplier_handles_returns
        and a.no_inventory_commitment and a.fulfillment_terms_ref ~ '[^[:space:]]'
        and a.fulfillment_reviewer ~ '[^[:space:]]'
        and a.fulfillment_reviewed_at <= now()
      ))
  and r.origin_verified and r.domestic_fulfillment_verified
  and r.quality_verified and r.safety_verified and r.image_rights_verified
  and r.recall_clear
  and r.recall_checked_at between now() - interval '7 days' and now()
  and r.reviewed_at is not null and r.reviewer is not null
  and not exists (select 1 from public.recalls c where c.product_id = p.id and c.active)
  and 6 = (select count(distinct e.kind) from public.evidence e
           where e.product_id = p.id and e.verified_at is not null);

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
