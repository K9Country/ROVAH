import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@22.3.2';

type IdentityEvent = {
  type?: string;
  data?: { object?: { id?: string } };
};

const liveIdentityKey = () =>
  Deno.env.get('STRIPE_IDENTITY_SECRET_KEY') ?? Deno.env.get('STRIPE_SECRET_KEY');

const isLiveConfiguration = (secretKey: string | undefined) =>
  Boolean(secretKey?.startsWith('sk_live_') || secretKey?.startsWith('rk_live_'));

const statusForEvent = (eventType: string) => {
  if (eventType === 'identity.verification_session.verified') return 'verified';
  if (eventType === 'identity.verification_session.requires_input') return 'requires_input';
  if (eventType === 'identity.verification_session.processing') return 'processing';
  if (eventType === 'identity.verification_session.canceled') return 'canceled';
  if (eventType === 'identity.verification_session.redacted') return 'redacted';
  return null;
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const secretKey = liveIdentityKey();
  const webhookSecret = Deno.env.get('STRIPE_IDENTITY_WEBHOOK_SECRET');
  if (!isLiveConfiguration(secretKey) || !webhookSecret) {
    return new Response('Optional ID verification is not configured', { status: 503 });
  }

  try {
    const signature = req.headers.get('stripe-signature');
    if (!signature) return new Response('Missing Stripe signature', { status: 400 });

    const stripe = new Stripe(secretKey);
    const event = await stripe.webhooks.constructEventAsync(
      await req.text(),
      signature,
      webhookSecret,
    ) as IdentityEvent;
    const status = statusForEvent(event.type ?? '');
    const sessionId = event.data?.object?.id;
    if (!status || !sessionId) return new Response('ignored', { status: 200 });

    const service = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );
    const { error } = await service
      .from('identity_verifications')
      .update({
        status,
        verified_at: status === 'verified' ? new Date().toISOString() : null,
      })
      .eq('stripe_verification_session_id', sessionId)
      .eq('mode', 'live');
    if (error) throw error;

    return new Response('ok', { status: 200 });
  } catch (error) {
    // Signature failures must return non-2xx; Stripe will retry transient failures.
    // Never log raw event bodies or Stripe signatures.
    console.error('stripe-identity-webhook', error instanceof Error ? error.message : 'unknown error');
    return new Response('Invalid Stripe Identity webhook', { status: 400 });
  }
});
