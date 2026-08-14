import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

type HealthState = {
  consecutive_failures: number;
  incident_open: boolean;
  last_error: string | null;
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const toE164 = (value: string) => {
  const digits = value.replace(/\D/g, '');
  if (value.trim().startsWith('+') && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
};

async function checkSite() {
  const pageResponse = await fetch('https://rovah.dog/choose-path', {
    headers: { 'Cache-Control': 'no-cache' },
    redirect: 'follow',
    signal: AbortSignal.timeout(12_000),
  });
  const page = await pageResponse.text();
  const bundlePath = page.match(/src="(\/_expo\/static\/js\/web\/entry-[^"]+\.js)"/)?.[1];
  if (!pageResponse.ok || !bundlePath) {
    return { ok: false, detail: `Entry page returned HTTP ${pageResponse.status} without a valid web bundle.` };
  }

  const bundleResponse = await fetch(`https://rovah.dog${bundlePath}`, {
    headers: { 'Cache-Control': 'no-cache' },
    signal: AbortSignal.timeout(12_000),
  });
  if (!bundleResponse.ok) {
    return { ok: false, detail: `Web bundle returned HTTP ${bundleResponse.status}.` };
  }

  return { ok: true, detail: `Entry page and bundle are available (${pageResponse.status}/${bundleResponse.status}).` };
}

async function notify({ subject, body }: { subject: string; body: string }) {
  const email = Deno.env.get('HEALTH_ALERT_TO_EMAIL')?.trim();
  const phone = toE164(Deno.env.get('HEALTH_ALERT_TO_PHONE') ?? '');
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
  const authToken = Deno.env.get('TWILIO_AUTH_TOKEN');
  const fromPhone = toE164(Deno.env.get('TWILIO_FROM_NUMBER') ?? '');
  const fromEmail = Deno.env.get('NOTIFICATION_FROM_EMAIL') ?? 'support@rovah.dog';

  const results = await Promise.all([
    email && resendApiKey
      ? fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: `ROVAH Health <${fromEmail}>`,
            to: [email],
            subject,
            html: `<p>${body.replace(/\n/g, '<br />')}</p>`,
          }),
        }).then((response) => response.ok).catch(() => false)
      : Promise.resolve(false),
    phone && accountSid && authToken && fromPhone
      ? fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ To: phone, From: fromPhone, Body: `${subject}\n\n${body}` }),
        }).then((response) => response.ok).catch(() => false)
      : Promise.resolve(false),
  ]);
  return { email: results[0], sms: results[1] };
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const runnerSecret = Deno.env.get('PAYOUT_RUNNER_SECRET') ?? '';
  if (!runnerSecret || request.headers.get('x-health-monitor-secret') !== runnerSecret) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const service = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );
  const result = await checkSite().catch((error) => ({
    ok: false,
    detail: error instanceof Error ? error.message : 'Health check failed unexpectedly.',
  }));
  const { data: existing } = await service
    .from('rovah_health_monitor_state')
    .select('consecutive_failures, incident_open, last_error')
    .eq('monitor_key', 'production')
    .maybeSingle<HealthState>();

  const prior = existing ?? { consecutive_failures: 0, incident_open: false, last_error: null };
  const failures = result.ok ? 0 : prior.consecutive_failures + 1;
  let incidentOpen = prior.incident_open;
  let notification: { email: boolean; sms: boolean } | null = null;

  if (!result.ok && failures >= 2 && !prior.incident_open) {
    notification = await notify({
      subject: 'ROVAH production health alert',
      body: `ROVAH could not verify its entry page twice in a row.\n${result.detail}\nTime: ${new Date().toISOString()}\nCheck: https://rovah.dog`,
    });
    // Keep retrying on later checks until at least one private delivery succeeds.
    incidentOpen = notification.email || notification.sms;
  } else if (result.ok && prior.incident_open) {
    notification = await notify({
      subject: 'ROVAH production recovered',
      body: `ROVAH production health checks are passing again.\n${result.detail}\nTime: ${new Date().toISOString()}`,
    });
    // Preserve the open incident if both providers are unavailable, so recovery is retried.
    incidentOpen = !(notification.email || notification.sms);
  } else if (result.ok) {
    incidentOpen = false;
  }

  const { error: stateError } = await service.from('rovah_health_monitor_state').upsert({
    monitor_key: 'production',
    consecutive_failures: failures,
    incident_open: incidentOpen,
    last_error: result.ok ? null : result.detail,
    last_checked_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (stateError) return json({ error: 'Unable to record health state' }, 500);

  return json({ ok: result.ok, failures, incidentOpen, notification });
});
