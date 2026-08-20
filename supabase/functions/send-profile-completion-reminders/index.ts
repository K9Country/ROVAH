import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] ?? character));
const hasText = (value: string | null | undefined) => Boolean(value?.trim());

type Profile = { user_id: string; first_name: string | null; full_name: string | null; profile_completed_at: string | null };
type Dog = { user_id: string; name: string | null; breed: string | null; age: string | number | null; size: string | null; behavior_traits: string[] | null };
type SmsPreference = { user_id: string; sms_updates: boolean | null; consented_phone: string | null; opted_out_at: string | null };
type Reminder = { userId: string; email: string; parentComplete: boolean; dogComplete: boolean; smsOptedIn: boolean; subject: string; html: string };

const isCompleteDog = (dog: Dog) => hasText(dog.name) && hasText(dog.breed) && dog.age !== null && hasText(dog.size) && (dog.behavior_traits?.length ?? 0) > 0;

function buildReminder(userId: string, email: string, profile: Profile | undefined, dogComplete: boolean, smsOptedIn: boolean, appUrl: string): Reminder | null {
  const parentComplete = Boolean(profile?.profile_completed_at);
  if (parentComplete && dogComplete && smsOptedIn) return null;
  const firstName = profile?.first_name?.trim() || profile?.full_name?.trim().split(/\s+/)[0] || 'there';
  const missing = [!parentComplete ? 'Parent Profile' : null, !dogComplete ? 'Dog Profile' : null].filter(Boolean) as string[];
  const textInvitation = !smsOptedIn ? '<p><strong>Optional:</strong> You can also choose ROVAH text updates for reservation, account, and message notices. Consent is never required to use ROVAH.</p>' : '';
  const actionUrl = !parentComplete ? `${appUrl}/profile` : !dogComplete ? `${appUrl}/dog-profiles` : `${appUrl}/dashboard`;
  const actionLabel = !parentComplete ? 'Complete Parent Profile' : !dogComplete ? 'Complete Dog Profile' : 'Open ROVAH';
  const heading = missing.length ? `Complete your ${missing.join(' and ')}` : 'Stay updated with ROVAH';
  const detail = missing.length ? `Please sign in and complete your ${missing.join(' and ')}. These details help make private-space visits safer and easier to plan.` : 'Your Parent and Dog Profiles are ready. If you would like text updates about reservations, account activity, and messages, you can choose them when you open ROVAH.';
  return {
    userId, email, parentComplete, dogComplete, smsOptedIn,
    subject: missing.length ? `Finish your ROVAH ${missing.join(' and ')}` : 'Stay updated with ROVAH texts (optional)',
    html: `<div style="font-family:Arial,sans-serif;color:#233d28;line-height:1.5"><h1>${escapeHtml(heading)}</h1><p>Hi ${escapeHtml(firstName)},</p><p>${escapeHtml(detail)}</p>${textInvitation}<p style="margin:24px 0"><a href="${actionUrl}" style="display:inline-block;background:#233d28;border-radius:8px;color:#fffdf8;font-weight:700;padding:12px 18px;text-decoration:none">${actionLabel}</a></p><p>If you have questions, reply to this email and the ROVAH team will help.</p><p>Thank you,<br />ROVAH — Freedom for Dogs</p></div>`,
  };
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return json({ error: 'Administrator sign-in required.' }, 401);
  const service = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
  const { data: { user }, error: userError } = await service.auth.getUser(authorization.slice(7));
  if (userError || !user) return json({ error: 'Administrator sign-in required.' }, 401);
  const { data: administrator } = await service.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!administrator) return json({ error: 'Administrator access required.' }, 403);
  const { mode = 'preview' } = await request.json().catch(() => ({})) as { mode?: 'preview' | 'send' };
  if (mode !== 'preview' && mode !== 'send') return json({ error: 'Invalid campaign mode.' }, 400);

  const appUrl = (Deno.env.get('APP_URL') ?? 'https://rovah.dog').replace(/\/$/, '');
  const [{ data: roles }, { data: profiles }, { data: dogs }, { data: preferences }, usersResult] = await Promise.all([
    service.from('account_roles').select('user_id').eq('account_type', 'member'),
    service.from('guest_profiles').select('user_id, first_name, full_name, profile_completed_at'),
    service.from('dog_profiles').select('user_id, name, breed, age, size, behavior_traits'),
    service.from('sms_notification_preferences').select('user_id, sms_updates, consented_phone, opted_out_at'),
    service.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  if (usersResult.error) return json({ error: 'Unable to load guest accounts.' }, 500);
  const memberIds = new Set((roles ?? []).map((role) => role.user_id));
  const profileByUser = new Map(((profiles ?? []) as Profile[]).map((profile) => [profile.user_id, profile]));
  const dogsByUser = new Map<string, Dog[]>();
  for (const dog of (dogs ?? []) as Dog[]) dogsByUser.set(dog.user_id, [...(dogsByUser.get(dog.user_id) ?? []), dog]);
  const preferenceByUser = new Map(((preferences ?? []) as SmsPreference[]).map((preference) => [preference.user_id, preference]));
  const reminders = usersResult.data.users.flatMap((account) => {
    if (!memberIds.has(account.id) || !account.email) return [];
    // This campaign is for guests who started a profile. Accounts without a
    // guest profile receive a separate onboarding message instead.
    const profile = profileByUser.get(account.id);
    if (!profile) return [];
    const preference = preferenceByUser.get(account.id);
    const smsOptedIn = Boolean(preference?.sms_updates && !preference.opted_out_at && hasText(preference.consented_phone));
    const reminder = buildReminder(account.id, account.email.trim().toLowerCase(), profile, (dogsByUser.get(account.id) ?? []).some(isCompleteDog), smsOptedIn, appUrl);
    return reminder ? [reminder] : [];
  });
  const summary = { total: reminders.length, parentAndDogMissing: reminders.filter((r) => !r.parentComplete && !r.dogComplete).length, parentOnlyMissing: reminders.filter((r) => !r.parentComplete && r.dogComplete).length, dogOnlyMissing: reminders.filter((r) => r.parentComplete && !r.dogComplete).length, optionalTextsOnly: reminders.filter((r) => r.parentComplete && r.dogComplete && !r.smsOptedIn).length };
  if (mode === 'preview') return json({ ok: true, preview: summary });
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) return json({ error: 'Email delivery is not configured.' }, 503);
  let sent = 0; let skipped = 0; let failed = 0;
  for (const reminder of reminders) {
    const { error: logError } = await service.from('app_email_notifications').insert({ event_type: 'profile_completion_reminder_v1', resource_id: reminder.userId, recipient_email: reminder.email });
    if (logError) { if (logError.code === '23505') skipped += 1; else failed += 1; continue; }
    const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: `ROVAH Support <${Deno.env.get('NOTIFICATION_FROM_EMAIL') ?? 'support@rovah.dog'}>`, to: [reminder.email], subject: reminder.subject, html: reminder.html }) });
    if (response.ok) sent += 1;
    else { failed += 1; await service.from('app_email_notifications').delete().eq('event_type', 'profile_completion_reminder_v1').eq('resource_id', reminder.userId).eq('recipient_email', reminder.email); }
  }
  return json({ ok: true, sent, skipped, failed, ...summary });
});
