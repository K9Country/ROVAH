import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

type PublicProperty = {
  id: string;
  name: string;
  city: string;
  state: string;
  short_description: string | null;
  is_fully_fenced: boolean;
  hero_image_url: string | null;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'Service is unavailable.' }, 503);

  try {
    const service = createClient(supabaseUrl, serviceRoleKey);
    const [rolesResult, citiesResult, propertiesResult, reviewsResult] = await Promise.all([
      service.from('account_roles').select('user_id, created_at').in('account_type', ['member', 'host']),
      service
        .from('guest_profiles')
        .select('city, state')
        .not('profile_completed_at', 'is', null)
        .not('city', 'is', null),
      service
        .from('properties')
        .select('id, name, city, state, short_description, is_fully_fenced, hero_image_url')
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(12),
      service
        .from('booking_reviews')
        .select('property_id, bone_rating, review_text, created_at')
        .eq('review_type', 'guest_to_host')
        .eq('comment_visibility', 'public')
        .order('created_at', { ascending: false }),
    ]);

    if (rolesResult.error || citiesResult.error || propertiesResult.error || reviewsResult.error) {
      throw rolesResult.error ?? citiesResult.error ?? propertiesResult.error ?? reviewsResult.error;
    }

    const memberJoinedAt = new Map<string, string>();
    (rolesResult.data ?? []).forEach((role) => {
      const current = memberJoinedAt.get(role.user_id);
      if (!current || new Date(role.created_at).getTime() < new Date(current).getTime()) {
        memberJoinedAt.set(role.user_id, role.created_at);
      }
    });
    const memberCount = memberJoinedAt.size;
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const newMembersLast30Days = [...memberJoinedAt.values()]
      .filter((joinedAt) => new Date(joinedAt).getTime() >= thirtyDaysAgo)
      .length;
    const cityCounts = new Map<string, { city: string; state: string; count: number }>();
    (citiesResult.data ?? []).forEach((profile) => {
      const city = profile.city?.trim();
      const state = profile.state?.trim();
      if (!city || !state) return;
      const key = `${city.toLowerCase()}|${state.toLowerCase()}`;
      const current = cityCounts.get(key) ?? { city, state, count: 0 };
      current.count += 1;
      cityCounts.set(key, current);
    });
    // Only publish cities shared by at least two completed guest profiles.
    const cities = [...cityCounts.values()]
      .filter((entry) => entry.count >= 2)
      .sort((left, right) => right.count - left.count || left.city.localeCompare(right.city))
      .slice(0, 8)
      .map(({ city, state }) => ({
        city: city.replace(/\b\w/g, (letter) => letter.toUpperCase()),
        state,
      }));

    const propertyRows = (propertiesResult.data ?? []) as PublicProperty[];
    const propertyIds = propertyRows.map((property) => property.id);
    const imageResult = propertyIds.length
      ? await service
        .from('property_images')
        .select('property_id, storage_path, display_order, is_cover')
        .in('property_id', propertyIds)
        .order('display_order')
      : { data: [], error: null };
    if (imageResult.error) throw imageResult.error;

    const imageByProperty = new Map<string, string>();
    const imageRows = imageResult.data ?? [];
    const preferredImages = new Map<string, { storage_path: string; is_cover: boolean }>();
    imageRows.forEach((image) => {
      const current = preferredImages.get(image.property_id);
      if (!current || (image.is_cover && !current.is_cover)) {
        preferredImages.set(image.property_id, { storage_path: image.storage_path, is_cover: image.is_cover });
      }
    });
    const imagePaths = [...preferredImages.values()].map((image) => image.storage_path);
    if (imagePaths.length) {
      const { data: signedImages, error: signedImagesError } = await service.storage
        .from('property-images')
        .createSignedUrls(imagePaths, 60 * 60);
      if (signedImagesError) throw signedImagesError;
      const signedUrlByPath = new Map(
        (signedImages ?? []).flatMap((image) => image.path && image.signedUrl
          ? [[image.path, image.signedUrl] as const]
          : []),
      );
      preferredImages.forEach((image, propertyId) => {
        const signedUrl = signedUrlByPath.get(image.storage_path);
        if (signedUrl) imageByProperty.set(propertyId, signedUrl);
      });
    }

    const reviews = (reviewsResult.data ?? []).filter((review) => Number.isFinite(Number(review.bone_rating)));
    const averageRating = reviews.length
      ? reviews.reduce((sum, review) => sum + Number(review.bone_rating), 0) / reviews.length
      : 0;
    const ratingsByProperty = new Map<string, number[]>();
    reviews.forEach((review) => {
      if (!review.property_id) return;
      ratingsByProperty.set(review.property_id, [
        ...(ratingsByProperty.get(review.property_id) ?? []),
        Number(review.bone_rating),
      ]);
    });

    return json({
      memberCount,
      newMembersLast30Days,
      cities,
      reviewSummary: {
        count: reviews.length,
        averageRating,
      },
      reviews: reviews
        .filter((review) => typeof review.review_text === 'string' && review.review_text.trim().length > 0)
        .slice(0, 12)
        .map((review) => ({ rating: Number(review.bone_rating), text: review.review_text.trim() })),
      properties: propertyRows.map((property) => {
        const ratings = ratingsByProperty.get(property.id) ?? [];
        return {
          id: property.id,
          name: property.name,
          city: property.city,
          state: property.state,
          description: property.short_description,
          isFullyFenced: property.is_fully_fenced,
          imageUrl: imageByProperty.get(property.id) ?? property.hero_image_url,
          reviewCount: ratings.length,
          averageRating: ratings.length
            ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
            : null,
        };
      }),
    });
  } catch (error) {
    console.error('get-public-discovery', error);
    return json({ error: 'We could not load ROVAH discovery information right now.' }, 500);
  }
});
