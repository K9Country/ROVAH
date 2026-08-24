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

const isLiveConfiguration = (secretKey: string | undefined) =>
  Boolean(secretKey?.startsWith('sk_live_') || secretKey?.startsWith('rk_live_'));

const nonAnonymousUser = async (supabase: ReturnType<typeof createClient>, authorization: string | null) => {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return null;
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user || user.is_anonymous) return null;
  return user;
};

const safeReturnUrl = (value: unknown, configuredUrl: string) => {
  try {
    const allowed = new URL(configuredUrl);
    const candidate = typeof value === 'string' ? new URL(value) : allowed;
    if (candidate.origin !== allowed.origin) return allowed.toString();
    return candidate.toString();
  } catch {
    return null;
  }
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const secretKey = liveIdentityKey();
  const configuredReturnUrl = (Deno.env.get('APP_URL') ?? 'https://rovah.dog').replace(/\/$/, '') + '/identity-verification';
  if (!isLiveConfiguration(secretKey)) {
    return json({ error: 'Optional ID verification is not configured in this environment.' }, 503);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  const user = await nonAnonymousUser(supabase, req.headers.get('Authorization'));
  if (!user) return json({ error: 'Sign in with a registered ROVAH account to use optional verification.' }, 401);

  try {
    await req.json().catch(() => ({}));
    const returnUrl = safeReturnUrl(undefined, configuredReturnUrl);
    if (!returnUrl) return json({ error: 'The configured return link is invalid.' }, 503);

    const { data: existing, error: existingError } = await supabase
      .from('identity_verifications')
      .select('stripe_verification_session_id, status, attempt_window_started_at, attempt_count')
      .eq('user_id', user.id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing?.status === 'verified') return json({ status: 'verified' });

    const now = Date.now();
    const windowStarted = existing?.attempt_window_started_at ? Date.parse(existing.attempt_window_started_at) : 0;
    const inCurrentWindow = windowStarted > 0 && now - windowStarted < 24 * 60 * 60 * 1000;
    const attemptCount = inCurrentWindow ? (existing?.attempt_count ?? 0) : 0;
    if (attemptCount >= 3) {
      return json({ error: 'For your security, please wait 24 hours before starting another verification.' }, 429);
    }

    const stripe = new Stripe(secretKey);
    if (existing?.stripe_verification_session_id && existing.status === 'requires_input') {
      const currentSession = await stripe.identity.verificationSessions.retrieve(existing.stripe_verification_session_id);
      if (currentSession.status === 'requires_input' && currentSession.url) {
        return json({ url: currentSession.url, status: 'requires_input' });
      }
    }

    const stripeSession = await stripe.identity.verificationSessions.create({
      type: 'document',
      options: { document: { require_matching_selfie: true } },
      return_url: returnUrl,
    });
    if (!stripeSession.url) throw new Error('Stripe did not provide a verification link.');

    const { error: saveError } = await supabase
      .from('identity_verifications')
      .upsert({
        user_id: user.id,
        stripe_verification_session_id: stripeSession.id,
        status: stripeSession.status === 'processing' ? 'processing' : 'requires_input',
        mode: 'live',
        attempt_window_started_at: inCurrentWindow ? existing?.attempt_window_started_at : new Date().toISOString(),
        attempt_count: attemptCount + 1,
        verified_at: null,
      }, { onConflict: 'user_id' });
    if (saveError) throw saveError;

    return json({ url: stripeSession.url, status: stripeSession.status });
  } catch (error) {
    // Do not log request payloads, verification documents, session URLs, or keys.
    console.error('start-identity-verification', error instanceof Error ? error.message : 'unknown error');
    return json({ error: 'We could not start optional verification. Please try again.' }, 500);
  }
});
