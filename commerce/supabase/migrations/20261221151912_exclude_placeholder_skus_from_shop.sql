-- Apply only to the dedicated ROVAH commerce database after the base schema.
-- Preserve existing permissions, output columns and all other approval requirements.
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
  and (a.channel = 'affiliate' or o.price_cents > 0)
  and r.origin_verified and r.domestic_fulfillment_verified
  and r.quality_verified and r.safety_verified and r.image_rights_verified
  and r.recall_clear
  and r.recall_checked_at between now() - interval '7 days' and now()
  and r.reviewed_at is not null and r.reviewer is not null
  and not exists (select 1 from public.recalls c where c.product_id = p.id and c.active)
  and 6 = (select count(distinct e.kind) from public.evidence e
           where e.product_id = p.id and e.verified_at is not null);
