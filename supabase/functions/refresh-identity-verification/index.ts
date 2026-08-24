import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@22.3.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://rovah.dog',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

const liveIdentityKey = () =>
  Deno.env.get('STRIPE_IDENTITY_SECRET_KEY') ?? Deno.env.get('STRIPE_SECRET_KEY');

const toRovahStatus = (stripeStatus: string) => {
  if (stripeStatus === 'verified') return 'verified';
  if (stripeStatus === 'processing') return 'processing';
  if (stripeStatus === 'canceled') return 'canceled';
  return 'requires_input';
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const secretKey = liveIdentityKey();
  if (!secretKey?.startsWith('sk_live_') && !secretKey?.startsWith('rk_live_')) {
    return json({ error: 'Optional ID verification is not configured.' }, 503);
  }

  const service = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: { user }, error: userError } = await service.auth.getUser(token);
  if (userError || !user || user.is_anonymous) return json({ error: 'Unauthorized' }, 401);

  try {
    const { data: record, error } = await service
      .from('identity_verifications')
      .select('stripe_verification_session_id, status, verified_at')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;
    if (!record?.stripe_verification_session_id || record.status === 'verified') return json(record ?? {});

    const stripe = new Stripe(secretKey);
    const session = await stripe.identity.verificationSessions.retrieve(record.stripe_verification_session_id);
    const status = toRovahStatus(session.status);
    const { data: updated, error: updateError } = await service
      .from('identity_verifications')
      .update({ status, verified_at: status === 'verified' ? new Date().toISOString() : null })
      .eq('user_id', user.id)
      .eq('mode', 'live')
      .select('status, verified_at')
      .maybeSingle();
    if (updateError) throw updateError;
    return json(updated ?? record);
  } catch (error) {
    console.error('refresh-identity-verification', error instanceof Error ? error.message : 'unknown error');
    return json({ error: 'We could not refresh optional verification.' }, 500);
  }
});
