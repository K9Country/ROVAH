-- storage.objects.owner_id is text. Comparing it directly with auth.uid()
-- (uuid) prevents a host from creating a promotion whenever a photo is used.
create or replace function public.create_site_promotion_draft(
  p_property_id uuid,
  p_message text,
  p_image_path text default null
)
returns public.local_promotions
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_promotion public.local_promotions;
  normalized_message text := trim(p_message);
  normalized_image_path text := nullif(trim(p_image_path), '');
  audience_count integer := 0;
begin
  if (select auth.uid()) is null
     or coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'true' then
    raise exception 'A permanent host account is required';
  end if;

  if not exists (
    select 1 from public.properties
    where id = p_property_id
      and host_id = (select auth.uid())
      and is_published = true
  ) then
    raise exception 'Choose one of your approved, published private spaces';
  end if;

  if not exists (
    select 1 from public.promotion_location_points
    where property_id = p_property_id
      and source = 'geocoded_site_address'
  ) then
    raise exception 'This site needs a valid saved address before a 50-mile audience can be calculated.';
  end if;

  if char_length(normalized_message) not between 1 and 280 then
    raise exception 'Promotion messages must be between 1 and 280 characters';
  end if;

  if lower(normalized_message) ~ '(https?://|www\\.|venmo|cashapp|paypal|wire transfer|text me|call me|free money|hate|kill)' then
    raise exception 'Please revise this promotion so it does not include outside contact, payment requests, or inappropriate language.';
  end if;

  if normalized_image_path is not null and (
    char_length(normalized_image_path) > 512
    or split_part(normalized_image_path, '/', 1) <> (select auth.uid()::text)
    or not exists (
      select 1 from storage.objects
      where bucket_id = 'promotion-images'
        and name = normalized_image_path
        and owner_id = (select auth.uid()::text)
    )
  ) then
    raise exception 'Choose a valid photo from your device';
  end if;

  if exists (
    select 1 from public.local_promotions
    where property_id = p_property_id
      and host_id = (select auth.uid())
      and status in ('draft', 'pending_payment', 'active')
      and created_at > now() - interval '7 days'
  ) then
    raise exception 'This site already has a current promotion. Finish, cancel, or wait before creating another.';
  end if;

  select count(*)::integer into audience_count
  from public.site_promotion_eligible_members(p_property_id);

  insert into public.local_promotions (
    host_id, property_id, message, message_hash, image_path,
    amount_cents, radius_miles, status, moderation_status,
    eligible_member_count, test_visible
  ) values (
    (select auth.uid()), p_property_id, normalized_message,
    md5(lower(normalized_message)), normalized_image_path,
    200, 50, 'draft', 'approved', audience_count, false
  ) returning * into created_promotion;

  return created_promotion;
end;
$$;

revoke all on function public.create_site_promotion_draft(uuid, text, text) from public;
revoke execute on function public.create_site_promotion_draft(uuid, text, text) from anon;
grant execute on function public.create_site_promotion_draft(uuid, text, text) to authenticated;
