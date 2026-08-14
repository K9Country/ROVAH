import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

type MonitorAccount = { monitor_key: string; account_type: 'member' | 'host'; user_id: string };
type MonitorState = { consecutive_failures: number; incident_open: boolean };

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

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
      ? fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: `ROVAH Health <${fromEmail}>`, to: [email], subject, html: `<p>${body.replace(/\n/g, '<br />')}</p>` }) }).then((response) => response.ok).catch(() => false)
      : Promise.resolve(false),
    phone && accountSid && authToken && fromPhone
      ? fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, { method: 'POST', headers: { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ To: phone, From: fromPhone, Body: `${subject}\n\n${body}` }) }).then((response) => response.ok).catch(() => false)
      : Promise.resolve(false),
  ]);
  return emailSent || smsSent;
}

async function ensureAccount(
  service: ReturnType<typeof createClient>,
  monitorKey: string,
  accountType: 'member' | 'host',
  email: string,
  password: string,
) {
  const { data: saved } = await service
    .from('rovah_synthetic_auth_accounts')
    .select('monitor_key, account_type, user_id')
    .eq('monitor_key', monitorKey)
    .maybeSingle<MonitorAccount>();
  let userId = saved?.user_id;

  if (!userId) {
    const { data: users, error: usersError } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw usersError;
    userId = users.users.find((user) => user.email?.toLowerCase() === email.toLowerCase())?.id;
  }
  if (!userId) {
    const { data, error } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { monitor_account: true },
      // The production database enforces the same legal acceptance required
      // for customer accounts. These are fixed synthetic acknowledgements for
      // isolated monitoring identities; they never represent a real visitor.
      user_metadata: {
        full_name: `ROVAH synthetic ${accountType} monitor`,
        legal_acceptance: {
          agreement_accepted: true,
          terms_version: '2026-07-27',
          waiver_version: '2026-07-27',
          client_accepted_at: new Date().toISOString(),
          client_platform: 'production-health-monitor',
        },
      },
    });
    if (error || !data.user) throw error ?? new Error(`Unable to create ${monitorKey} account.`);
    userId = data.user.id;
  }

  const { error: roleError } = await service
    .from('account_roles')
    .upsert({ user_id: userId, account_type: accountType });
  if (roleError) throw roleError;
  const { error: accountError } = await service
    .from('rovah_synthetic_auth_accounts')
    .upsert({ monitor_key: monitorKey, account_type: accountType, user_id: userId, updated_at: new Date().toISOString() });
  if (accountError) throw accountError;

  return userId;
}

async function verifyAccount(email: string, password: string, expectedType: 'member' | 'host') {
  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw error ?? new Error(`${expectedType} sign-in did not return a user.`);
  try {
    const { data: role, error: roleError } = await client
      .from('account_roles')
      .select('account_type')
      .eq('user_id', data.user.id)
      .maybeSingle<{ account_type: string }>();
    if (roleError) throw roleError;
    if (role?.account_type !== expectedType) throw new Error(`${expectedType} role lookup returned ${role?.account_type ?? 'no role'}.`);
  } finally {
    await client.auth.signOut({ scope: 'local' });
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const runnerSecret = Deno.env.get('PAYOUT_RUNNER_SECRET') ?? '';
  if (!runnerSecret || request.headers.get('x-health-monitor-secret') !== runnerSecret) return json({ error: 'Unauthorized' }, 401);

  const guestEmail = Deno.env.get('SYNTHETIC_GUEST_EMAIL') ?? '';
  const guestPassword = Deno.env.get('SYNTHETIC_GUEST_PASSWORD') ?? '';
  const hostEmail = Deno.env.get('SYNTHETIC_HOST_EMAIL') ?? '';
  const hostPassword = Deno.env.get('SYNTHETIC_HOST_PASSWORD') ?? '';
  if (!guestEmail || !guestPassword || !hostEmail || !hostPassword) return json({ error: 'Synthetic monitor credentials are not configured' }, 500);

  const service = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const result = await (async () => {
    await ensureAccount(service, 'guest', 'member', guestEmail, guestPassword);
    await ensureAccount(service, 'host', 'host', hostEmail, hostPassword);
    await verifyAccount(guestEmail, guestPassword, 'member');
    await verifyAccount(hostEmail, hostPassword, 'host');
    return { ok: true, detail: 'Guest and host sign-in plus protected role lookups passed.' };
  })().catch((error) => ({ ok: false, detail: error instanceof Error ? error.message : 'Authentication monitor failed unexpectedly.' }));

  const { data: existing } = await service
    .from('rovah_synthetic_auth_monitor_state')
    .select('consecutive_failures, incident_open')
    .eq('monitor_key', 'production-auth')
    .maybeSingle<MonitorState>();
  const prior = existing ?? { consecutive_failures: 0, incident_open: false };
  const failures = result.ok ? 0 : prior.consecutive_failures + 1;
  let incidentOpen = prior.incident_open;
  let notified = false;
  if (!result.ok && failures >= 2 && !prior.incident_open) {
    notified = await notify('ROVAH sign-in health alert', `ROVAH could not complete guest and host sign-in checks twice in a row.\n${result.detail}\nTime: ${new Date().toISOString()}\nCheck: https://rovah.dog`);
    incidentOpen = notified;
  } else if (result.ok && prior.incident_open) {
    notified = await notify('ROVAH sign-in health recovered', `Guest and host sign-in checks are passing again.\n${result.detail}\nTime: ${new Date().toISOString()}`);
    incidentOpen = !notified;
  } else if (result.ok) {
    incidentOpen = false;
  }

  const { error: stateError } = await service.from('rovah_synthetic_auth_monitor_state').upsert({
    monitor_key: 'production-auth', consecutive_failures: failures, incident_open: incidentOpen,
    last_error: result.ok ? null : result.detail, last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  });
  if (stateError) return json({ error: 'Unable to record health state' }, 500);
  return json({ ok: result.ok, failures, incidentOpen, notified, detail: result.detail });
});
