import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

type ErrorReport = {
  kind?: unknown;
  message?: unknown;
  page?: unknown;
};

const allowedOrigins = new Set(['https://rovah.dog', 'https://www.rovah.dog']);
const allowedKinds = new Set(['render_error', 'unhandled_error', 'unhandled_rejection']);
const json = (body: Record<string, unknown>, status = 200, origin?: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...(origin && allowedOrigins.has(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
    },
  });

const cleanText = (value: unknown, maxLength: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, maxLength) : '';

async function fingerprint(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const toE164 = (value: string) => {
  const digits = value.replace(/\D/g, '');
  if (value.trim().startsWith('+') && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
};

async function notify(subject: string, body: string) {
  const email = Deno.env.get('HEALTH_ALERT_TO_EMAIL')?.trim();
  const phone = toE164(Deno.env.get('HEALTH_ALERT_TO_PHONE') ?? '');
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
  const authToken = Deno.env.get('TWILIO_AUTH_TOKEN');
  const fromPhone = toE164(Deno.env.get('TWILIO_FROM_NUMBER') ?? '');
  const fromEmail = Deno.env.get('NOTIFICATION_FROM_EMAIL') ?? 'support@rovah.dog';

  const [emailSent, smsSent] = await Promise.all([
    email && resendApiKey
      ? fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: `ROVAH Health <${fromEmail}>`, to: [email], subject, html: `<p>${body.replace(/\n/g, '<br />')}</p>` }),
        }).then((response) => response.ok).catch(() => false)
      : Promise.resolve(false),
    phone && accountSid && authToken && fromPhone
      ? fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ To: phone, From: fromPhone, Body: `${subject}\n\n${body}` }),
        }).then((response) => response.ok).catch(() => false)
      : Promise.resolve(false),
  ]);
  return emailSent || smsSent;
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  if (request.method === 'OPTIONS') {
    return allowedOrigins.has(origin)
      ? new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' } })
      : json({ error: 'Origin not allowed' }, 403);
  }
  if (request.method !== 'POST' || !allowedOrigins.has(origin)) return json({ error: 'Not allowed' }, 403, origin);

  const report = await request.json().catch(() => ({})) as ErrorReport;
  const kind = cleanText(report.kind, 40);
  const message = cleanText(report.message, 500);
  const page = cleanText(report.page, 200);
  if (!allowedKinds.has(kind) || !message || !page.startsWith('/')) return json({ error: 'Invalid report' }, 400, origin);

  const service = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const errorFingerprint = await fingerprint(`${kind}|${page}|${message}`);
  const now = new Date();
  const since = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  const globalSince = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
  const { data: existing } = await service
    .from('rovah_client_error_alerts')
    .select('last_alerted_at')
    .eq('fingerprint', errorFingerprint)
    .maybeSingle<{ last_alerted_at: string | null }>();
  const { data: recentlyAlerted } = await service
    .from('rovah_client_error_alerts')
    .select('fingerprint')
    .gte('last_alerted_at', globalSince)
    .limit(1);

  const mayAlert = !recentlyAlerted?.length && (!existing?.last_alerted_at || existing.last_alerted_at < since);
  const sent = mayAlert && await notify(
    'ROVAH browser error alert',
    `A visitor's browser encountered a production error.\nType: ${kind}\nPage: ${page}\nError: ${message}\nTime: ${now.toISOString()}\nCheck: https://rovah.dog`,
  );

  const { error } = await service.from('rovah_client_error_alerts').upsert({
    fingerprint: errorFingerprint,
    kind,
    page,
    message,
    last_seen_at: now.toISOString(),
    ...(sent ? { last_alerted_at: now.toISOString() } : {}),
  });
  if (error) return json({ error: 'Unable to record report' }, 500, origin);

  return json({ accepted: true }, 202, origin);
});
