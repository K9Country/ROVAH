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

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const { propertyId } = await request.json().catch(() => ({}));
  if (typeof propertyId !== 'string' || !propertyId) return json({ error: 'Property ID is required.' }, 400);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'Service is unavailable.' }, 503);

  const service = createClient(supabaseUrl, serviceRoleKey);
  const { data: property, error: propertyError } = await service
    .from('properties')
    .select('host_id')
    .eq('id', propertyId)
    .eq('is_published', true)
    .maybeSingle();
  if (propertyError) return json({ error: 'Unable to verify this site.' }, 500);
  if (!property?.host_id) return json({ error: 'Site not found.' }, 404);

  const { data: host, error: hostError } = await service
    .from('host_profiles')
    .select('profile_image_path')
    .eq('user_id', property.host_id)
    .maybeSingle();
  if (hostError) return json({ error: 'Unable to load the host photo.' }, 500);

  // Stripe Identity records remain private. This endpoint exposes only the
  // single public-safe fact a guest needs for a published site.
  const { data: identity, error: identityError } = await service
    .from('identity_verifications')
    .select('status')
    .eq('user_id', property.host_id)
    .maybeSingle();
  if (identityError) return json({ error: 'Unable to load the host verification status.' }, 500);

  const photoUrl = host?.profile_image_path
    ? service.storage.from('host-profile-images').getPublicUrl(host.profile_image_path).data.publicUrl
    : null;
  return json({ photoUrl, identityVerified: identity?.status === 'verified' });
});
