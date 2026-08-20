import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const toE164 = (value: string) => {
  const digits = value.replace(/\D/g, '');
  if (value.trim().startsWith('+') && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
};

const reservationTime = (value: string) => new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/New_York',
}).format(new Date(value));

const reservationDate = (value: string) => new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'America/New_York',
}).format(new Date(value));

const smsFooter = 'Reply STOP to opt out or HELP for help.';

async function sendSms({
  admin,
  bookingId,
  recipientUserId,
  phone,
  eventType,
  body,
  accountSid,
  authToken,
  from,
}: {
  admin: ReturnType<typeof createClient>;
  bookingId: string;
  recipientUserId: string;
  phone: string | null;
  eventType: 'reservation_reminder_host' | 'reservation_reminder_guest';
  body: string;
  accountSid: string;
  authToken: string;
  from: string;
}) {
  const normalizedPhone = phone ? toE164(phone) : null;
  if (!normalizedPhone) return 'no_valid_phone';

  const { data: preference } = await admin
    .from('sms_notification_preferences')
    .select('sms_updates, consented_phone, opted_out_at')
    .eq('user_id', recipientUserId)
    .maybeSingle();
  const consentedPhone = toE164(preference?.consented_phone ?? '');
  if (!preference?.sms_updates || preference.opted_out_at || consentedPhone !== normalizedPhone) return 'not_opted_in';

  const recipientLog = `sms:${normalizedPhone}`;
  const { error: claimError } = await admin.from('app_email_notifications').insert({
    event_type: eventType,
    resource_id: bookingId,
    recipient_email: recipientLog,
  });
  if (claimError?.code === '23505') return 'already_sent';
  if (claimError) throw claimError;

  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: normalizedPhone, From: from, Body: body }),
  });
  if (!response.ok) {
    await admin.from('app_email_notifications').delete()
      .eq('event_type', eventType)
      .eq('resource_id', bookingId)
      .eq('recipient_email', recipientLog);
    throw new Error(`Twilio rejected ${eventType}`);
  }
  return 'sent';
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const schedulerSecret = Deno.env.get('PAYOUT_RUNNER_SECRET');
  if (!schedulerSecret || req.headers.get('x-payment-capture-secret') !== schedulerSecret) {
    return new Response('Unauthorized', { status: 401 });
  }

  const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
  const authToken = Deno.env.get('TWILIO_AUTH_TOKEN');
  const from = toE164(Deno.env.get('TWILIO_FROM_NUMBER') ?? '');
  const appUrl = (Deno.env.get('APP_URL') ?? 'https://rovah.dog').replace(/\/$/, '');
  if (!accountSid || !authToken || !from) return new Response('SMS is not configured', { status: 503 });

  try {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );
    const now = Date.now();
    const windowStart = new Date(now + 50 * 60_000).toISOString();
    const windowEnd = new Date(now + 70 * 60_000).toISOString();
    const { data: bookings, error } = await admin
      .from('bookings')
      .select('id, guest_id, start_at, end_at, dog_count, status, booking_dogs(name), properties(id, name, host_id, site_address, city, state, postal_code)')
      .eq('status', 'confirmed')
      .gte('start_at', windowStart)
      .lte('start_at', windowEnd)
      .order('start_at', { ascending: true })
      .limit(100);
    if (error) throw error;

    const results: Array<{ bookingId: string; host: string; guest: string }> = [];
    for (const booking of bookings ?? []) {
      const property = Array.isArray(booking.properties) ? booking.properties[0] : booking.properties;
      if (!property) continue;
      const [{ data: host }, { data: guest }] = await Promise.all([
        admin.from('host_profiles').select('phone, full_name').eq('user_id', property.host_id).maybeSingle(),
        admin.from('guest_profiles').select('phone, full_name').eq('user_id', booking.guest_id).maybeSingle(),
      ]);
      const startTime = reservationTime(booking.start_at);
      const endTime = reservationTime(booking.end_at);
      const date = reservationDate(booking.start_at);
      const address = [property.site_address, property.city, property.state, property.postal_code]
        .filter(Boolean)
        .join(', ');
      const guestName = guest?.full_name?.trim() || 'Your guest';
      const dogNames = (booking.booking_dogs ?? []).map((dog) => dog.name?.trim()).filter(Boolean);
      const dogs = dogNames.length > 0 ? dogNames.join(', ') : `${booking.dog_count ?? 0} dog${booking.dog_count === 1 ? '' : 's'}`;
      const guestReservationUrl = `${appUrl}/reservations?bookingId=${encodeURIComponent(booking.id)}`;
      const hostReservationUrl = `${appUrl}/host-reservations?propertyId=${encodeURIComponent(property.id)}&bookingId=${encodeURIComponent(booking.id)}`;
      const [hostResult, guestResult] = await Promise.all([
        sendSms({
          admin,
          bookingId: booking.id,
          recipientUserId: property.host_id,
          phone: host?.phone ?? null,
          eventType: 'reservation_reminder_host',
          body: `ROVAH • VISIT STARTS IN 1 HOUR\n\nSite: ${property.name || 'Your private space'}\nGuest: ${guestName}\nDate: ${date}\nTime: ${startTime}–${endTime}\nDogs: ${dogs}\n\nPrepare for this visit in ROVAH:\n${hostReservationUrl}\n\n${smsFooter}`,
          accountSid,
          authToken,
          from,
        }),
        sendSms({
          admin,
          bookingId: booking.id,
          recipientUserId: booking.guest_id,
          phone: guest?.phone ?? null,
          eventType: 'reservation_reminder_guest',
          body: `ROVAH • YOUR VISIT STARTS IN 1 HOUR\n\nSite: ${property.name || 'Your private space'}\nAddress: ${address || 'Open ROVAH for the site address.'}\nDate: ${date}\nTime: ${startTime}–${endTime}\nDogs: ${dogs}\n\nOpen your visit details in ROVAH:\n${guestReservationUrl}\n\n${smsFooter}`,
          accountSid,
          authToken,
          from,
        }),
      ]);
      results.push({ bookingId: booking.id, host: hostResult, guest: guestResult });
    }
    return Response.json({ processed: results.length, results });
  } catch (error) {
    console.error('notify-reservation-reminders', error);
    return new Response('Unable to send reservation reminders', { status: 500 });
  }
});
