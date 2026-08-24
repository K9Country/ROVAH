import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

type NotificationType =
  | 'reservation_created'
  | 'message_created'
  | 'host_profile_created'
  | 'member_report_created';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character] ?? character));

const toE164 = (value: string) => {
  const digits = value.replace(/\D/g, '');
  if (value.trim().startsWith('+') && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
};

type SmsPreference = {
  sms_updates?: boolean | null;
  consented_phone?: string | null;
  opted_out_at?: string | null;
};

const hasActiveSmsConsent = (phone: string | null | undefined, preference: SmsPreference | null | undefined) => {
  const currentPhone = toE164(phone ?? '');
  const consentedPhone = toE164(preference?.consented_phone ?? '');
  return Boolean(currentPhone && preference?.sms_updates && !preference.opted_out_at && currentPhone === consentedPhone);
};

const friendlyDate = (value: string | null, timeZone?: string | null) => value
  ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: timeZone ?? undefined }).format(new Date(value))
  : 'the scheduled time';

const currency = (value: number | string | null | undefined) => `$${Number(value ?? 0).toFixed(2)}`;

const smsDate = (value: string | null, timeZone?: string | null) => value
  ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: timeZone ?? undefined }).format(new Date(value))
  : 'Scheduled date unavailable';

const smsTime = (value: string | null, timeZone?: string | null) => value
  ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: timeZone ?? undefined }).format(new Date(value))
  : 'Scheduled time unavailable';

const smsNames = (dogs: Array<{ name?: string | null }> | null | undefined, dogCount: number | null | undefined) => {
  const names = (dogs ?? []).map((dog) => dog.name?.trim()).filter(Boolean);
  return names.length > 0 ? names.join(', ') : `${dogCount ?? 0} dog${dogCount === 1 ? '' : 's'}`;
};

const smsExcerpt = (value: string | null | undefined) => {
  const normalized = value?.replace(/\s+/g, ' ').trim() ?? '';
  return normalized.length > 600 ? `${normalized.slice(0, 597).trimEnd()}…` : normalized;
};

const smsFooter = 'Reply STOP to opt out or HELP for help.';

const actionLink = (url: string, label: string) =>
  `<p style="margin:24px 0"><a href="${url}" style="display:inline-block;background:#233d28;border-radius:8px;color:#fffdf8;font-weight:700;padding:12px 18px;text-decoration:none">${label}</a></p>`;

const facebookLink =
  '<p style="margin:24px 0 0"><a href="https://www.facebook.com/ROVAH.dog/" style="color:#233d28;font-weight:700">Follow ROVAH on Facebook</a></p>';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const service = createClient(supabaseUrl, serviceRoleKey);
    const authorization = req.headers.get('Authorization');
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    // Stripe's signed webhook can make this internal call after a successful
    // payment. The service-role key remains server-only and is never accepted
    // from the app browser.
    const automatedMessageSecret = Deno.env.get('PAYOUT_RUNNER_SECRET') ?? '';
    const isAutomatedReservationMessage = automatedMessageSecret.length > 0
      && req.headers.get('x-automated-message-secret') === automatedMessageSecret;
    const isTrustedServiceCall = token === serviceRoleKey || isAutomatedReservationMessage;
    if (!authorization?.startsWith('Bearer ') && !isAutomatedReservationMessage) return json({ error: 'Unauthorized' }, 401);
    const { data: { user }, error: userError } = isTrustedServiceCall
      ? { data: { user: null }, error: null }
      : await service.auth.getUser(token);
    if (!isTrustedServiceCall && (userError || !user)) return json({ error: 'Unauthorized' }, 401);

    const { type, resourceId } = await req.json() as { type?: NotificationType; resourceId?: string };
    if (!type || !resourceId) return json({ error: 'A notification type and record are required' }, 400);

    const resendApiKey = Deno.env.get('RESEND_API_KEY');

    const fromEmail = Deno.env.get('NOTIFICATION_FROM_EMAIL') ?? 'support@rovah.dog';
    const administratorEmail = Deno.env.get('ADMIN_NOTIFICATION_TO_EMAIL') ?? 'steve.myers@rovah.dog';
    const appUrl = (Deno.env.get('APP_URL') ?? 'https://rovah.dog').replace(/\/$/, '');
    const recipients: Array<{ email: string; subject: string; html: string }> = [];
    const smsNotifications: Array<{ recipient: string; body: string }> = [];

    if (type === 'reservation_created') {
      const { data: booking, error } = await service
        .from('bookings')
        .select('id, property_id, guest_id, start_at, end_at, dog_count, total_amount, status, payment_status, payment_provider, loyalty_pass_credit_hours_applied, properties(id, name, city, state, time_zone, host_id), booking_dogs(name), loyalty_pass_offers(name, credit_count, duration_months)')
        .eq('id', resourceId)
        .maybeSingle();
      if (error || !booking) return json({ error: 'Reservation not found' }, 404);
      const property = Array.isArray(booking.properties) ? booking.properties[0] : booking.properties;
      if (!property || (!isTrustedServiceCall && user?.id !== booking.guest_id && user?.id !== property.host_id)) return json({ error: 'Unauthorized' }, 403);

      const [
        { data: guestResult },
        { data: hostResult },
        { data: guestProfile },
        { data: hostProfile },
        { data: guestSmsPreference },
        { data: hostSmsPreference },
      ] = await Promise.all([
        service.auth.admin.getUserById(booking.guest_id),
        service.auth.admin.getUserById(property.host_id),
        service.from('guest_profiles').select('phone, full_name').eq('user_id', booking.guest_id).maybeSingle(),
        service.from('host_profiles').select('phone, full_name').eq('user_id', property.host_id).maybeSingle(),
        service
          .from('sms_notification_preferences')
          .select('sms_updates, consented_phone, opted_out_at')
          .eq('user_id', booking.guest_id)
          .maybeSingle(),
        service
          .from('sms_notification_preferences')
          .select('sms_updates, consented_phone, opted_out_at')
          .eq('user_id', property.host_id)
          .maybeSingle(),
      ]);
      const siteName = escapeHtml(property.name || 'your private space');
      const offer = Array.isArray(booking.loyalty_pass_offers) ? booking.loyalty_pass_offers[0] : booking.loyalty_pass_offers;
      const isSubscriptionPurchase = booking.payment_provider === 'loyalty_pass_purchase';
      const { data: subscriptionPass } = isSubscriptionPurchase
        ? await service
          .from('member_loyalty_passes')
          .select('credit_hours_total, credit_hours_remaining, expires_at, status')
          .eq('purchase_booking_id', booking.id)
          .maybeSingle()
        : { data: null };
      const dogs = (booking.booking_dogs ?? []).map((dog) => escapeHtml(dog.name)).join(', ') || `${booking.dog_count} dog${booking.dog_count === 1 ? '' : 's'}`;
      const siteTimeZone = property.time_zone || null;
      const visitDetails = `<p><strong>Private space:</strong> ${siteName}<br /><strong>Location:</strong> ${escapeHtml([property.city, property.state].filter(Boolean).join(', ') || 'Shown in ROVAH')}<br /><strong>Visit:</strong> ${escapeHtml(friendlyDate(booking.start_at, siteTimeZone))} to ${escapeHtml(friendlyDate(booking.end_at, siteTimeZone))}<br /><strong>Dogs:</strong> ${dogs}<br /><strong>Reservation total:</strong> ${currency(booking.total_amount)}</p>`;
      const subscriptionDetails = isSubscriptionPurchase
        ? `<p><strong>Subscription:</strong> ${escapeHtml(offer?.name || 'ROVAH subscription')}<br /><strong>Included visit credits:</strong> ${subscriptionPass?.credit_hours_total ?? offer?.credit_count ?? '—'}<br /><strong>Credits remaining after this visit:</strong> ${subscriptionPass?.credit_hours_remaining ?? '—'}<br /><strong>Valid through:</strong> ${escapeHtml(friendlyDate(subscriptionPass?.expires_at ?? null, siteTimeZone))}<br /><strong>Purchase status:</strong> ${subscriptionPass?.status === 'active' ? 'Paid and active' : 'Payment confirmed'}</p>`
        : `<p><strong>Payment:</strong> ${booking.payment_status === 'paid' ? 'Paid' : 'Scheduled for collection one hour before the visit begins.'}</p>`;
      const guestReservationUrl = `${appUrl}/reservations?bookingId=${encodeURIComponent(booking.id)}`;
      const hostReservationUrl = `${appUrl}/host-reservations?propertyId=${encodeURIComponent(property.id)}&bookingId=${encodeURIComponent(booking.id)}`;
      const title = isSubscriptionPurchase ? 'Your subscription purchase is confirmed' : 'Your reservation is confirmed';
      const guestSmsEnabled = hasActiveSmsConsent(guestProfile?.phone, guestSmsPreference);
      const hostSmsEnabled = hasActiveSmsConsent(hostProfile?.phone, hostSmsPreference);
      const smsVisitDetails = [
        `Site: ${property.name || 'Your private space'}`,
        `Date: ${smsDate(booking.start_at, siteTimeZone)}`,
        `Time: ${smsTime(booking.start_at, siteTimeZone)}–${smsTime(booking.end_at, siteTimeZone)}`,
        `Dogs: ${smsNames(booking.booking_dogs, booking.dog_count)}`,
      ].join('\n');
      const guestName = guestProfile?.full_name?.trim() || 'ROVAH guest';

      if (!guestSmsEnabled && guestResult.user?.email) recipients.push({
        email: guestResult.user.email,
        subject: `${isSubscriptionPurchase ? 'Subscription purchase confirmed' : 'Reservation confirmed'}: ${property.name || 'ROVAH private space'}`,
        html: `<div style="font-family:Arial,sans-serif;color:#233d28;line-height:1.5"><h1>${title}</h1>${visitDetails}${subscriptionDetails}${actionLink(guestReservationUrl, 'View in ROVAH')}${facebookLink}</div>`,
      });
      if (!hostSmsEnabled && hostResult.user?.email) recipients.push({
        email: hostResult.user.email,
        subject: `${isSubscriptionPurchase ? 'Subscription purchased' : 'New reservation'}: ${property.name || 'your ROVAH site'}`,
        html: `<div style="font-family:Arial,sans-serif;color:#233d28;line-height:1.5"><h1>${isSubscriptionPurchase ? 'A guest purchased a subscription' : 'You have a new reservation'}</h1>${visitDetails}${subscriptionDetails}${actionLink(hostReservationUrl, 'View in ROVAH')}${facebookLink}</div>`,
      });

      if (booking.status === 'confirmed' && guestSmsEnabled) {
        smsNotifications.push({
          recipient: toE164(guestProfile?.phone ?? '')!,
          body: isSubscriptionPurchase
            ? `ROVAH • SUBSCRIPTION CONFIRMED\n\nSite: ${property.name || 'Your private space'}\nPlan: ${offer?.name || 'ROVAH subscription'}\nCredits: ${subscriptionPass?.credit_hours_total ?? offer?.credit_count ?? '—'} one-hour visits\nValid through: ${smsDate(subscriptionPass?.expires_at ?? null, siteTimeZone)}\n\nOpen your subscription in ROVAH:\n${guestReservationUrl}\n\n${smsFooter}`
            : `ROVAH • RESERVATION CONFIRMED\n\n${smsVisitDetails}\nTotal: ${currency(booking.total_amount)}\n\nOpen your visit details in ROVAH:\n${guestReservationUrl}\n\n${smsFooter}`,
        });
      }
      if (booking.status === 'confirmed' && hostSmsEnabled) {
        smsNotifications.push({
          recipient: toE164(hostProfile?.phone ?? '')!,
          body: isSubscriptionPurchase
            ? `ROVAH • SUBSCRIPTION PURCHASE\n\nSite: ${property.name || 'Your private space'}\nGuest: ${guestName}\nPlan: ${offer?.name || 'ROVAH subscription'}\nCredits purchased: ${subscriptionPass?.credit_hours_total ?? offer?.credit_count ?? '—'} one-hour visits\n\nView the purchase in ROVAH:\n${hostReservationUrl}\n\n${smsFooter}`
            : `ROVAH • NEW RESERVATION\n\n${smsVisitDetails}\nGuest: ${guestName}\nReservation total: ${currency(booking.total_amount)}\n\nManage this visit in ROVAH:\n${hostReservationUrl}\n\n${smsFooter}`,
        });
      }
    }

    if (type === 'message_created') {
      const { data: message, error } = await service
        .from('property_messages')
        .select('id, sender_id, conversation_id, message_text, image_path, property_conversations(id, property_id, guest_id, host_id, properties(name))')
        .eq('id', resourceId)
        .maybeSingle();
      if (error || !message || (!isTrustedServiceCall && message.sender_id !== user?.id)) return json({ error: 'Message not found' }, 404);
      const conversation = Array.isArray(message.property_conversations) ? message.property_conversations[0] : message.property_conversations;
      if (!conversation) return json({ error: 'Conversation not found' }, 404);
      const recipientId = message.sender_id === conversation.guest_id ? conversation.host_id : conversation.guest_id;
      const isHostRecipient = recipientId === conversation.host_id;
      const isHostSender = message.sender_id === conversation.host_id;
      const [{ data: recipientResult }, { data: smsPreference }, { data: recipientProfile }, { data: senderProfile }] = await Promise.all([
        service.auth.admin.getUserById(recipientId),
        service
          .from('sms_notification_preferences')
          .select('sms_updates, consented_phone, opted_out_at')
          .eq('user_id', recipientId)
          .maybeSingle(),
        isHostRecipient
          ? service.from('host_profiles').select('phone').eq('user_id', recipientId).maybeSingle()
          : service.from('guest_profiles').select('phone').eq('user_id', recipientId).maybeSingle(),
        isHostSender
          ? service.from('host_profiles').select('full_name').eq('user_id', message.sender_id).maybeSingle()
          : service.from('guest_profiles').select('full_name').eq('user_id', message.sender_id).maybeSingle(),
      ]);
      const property = Array.isArray(conversation.properties) ? conversation.properties[0] : conversation.properties;
      const siteName = escapeHtml(property?.name || 'a ROVAH private space');
      const messagesUrl = `${appUrl}/messages/${encodeURIComponent(conversation.property_id)}?conversationId=${encodeURIComponent(conversation.id)}`;
      const messageText = message.message_text?.trim();
      const messagePreview = messageText
        ? `<div style="background:#f3f0e7;border-radius:8px;margin:16px 0;padding:14px">${escapeHtml(messageText).replace(/\n/g, '<br />')}</div>`
        : '<p><em>A photo was shared. Open the conversation in ROVAH to view it.</em></p>';
      const recipientSmsEnabled = hasActiveSmsConsent(recipientProfile?.phone, smsPreference);
      if (!recipientSmsEnabled && recipientResult.user?.email) recipients.push({
        email: recipientResult.user.email,
        subject: `New ROVAH message about ${property?.name || 'your reservation'}`,
        html: `<div style="font-family:Arial,sans-serif;color:#233d28;line-height:1.5"><h1>You have a new message</h1><p>You have a new message about ${siteName} in ROVAH.</p><p><strong>Message:</strong></p>${messagePreview}${actionLink(messagesUrl, 'Reply in ROVAH')}</div>${facebookLink}`,
      });

      if (recipientSmsEnabled) {
        const senderName = senderProfile?.full_name?.trim() || (isHostSender ? 'Your host' : 'A ROVAH guest');
        const text = smsExcerpt(messageText);
        smsNotifications.push({
          recipient: toE164(recipientProfile?.phone ?? '')!,
          body: text
            ? `ROVAH • NEW MESSAGE\n\nFrom: ${senderName}\nSite: ${property?.name || 'Your private space'}\n\n${text}\n\nReply in ROVAH:\n${messagesUrl}\n\n${smsFooter}`
            : `ROVAH • NEW PHOTO\n\nFrom: ${senderName}\nSite: ${property?.name || 'Your private space'}\n\nA photo was shared in your ROVAH conversation. View it here:\n${messagesUrl}\n\n${smsFooter}`,
        });
      }
    }

    if (type === 'host_profile_created') {
      if (user.id !== resourceId) return json({ error: 'Unauthorized' }, 403);
      const { data: hostProfile } = await service
        .from('host_profiles')
        .select('full_name, email')
        .eq('user_id', resourceId)
        .maybeSingle();
      const hostName = escapeHtml(hostProfile?.full_name || user.email || 'A new host');
      const hostEmail = escapeHtml(hostProfile?.email || user.email || 'No email available');
      const hostSmsName = (hostProfile?.full_name || user.email || 'A new host').replace(/\s+/g, ' ').trim();
      const administratorPhone = toE164(Deno.env.get('ADMIN_NOTIFICATION_TO_PHONE') ?? '');
      if (administratorPhone) smsNotifications.push({
        recipient: administratorPhone,
        body: `ROVAH: New host profile created by ${hostSmsName}. Review: ${appUrl}/admin`,
      });
      if (!administratorPhone) recipients.push({
        email: administratorEmail,
        subject: 'New ROVAH host profile created',
        html: `<div style="font-family:Arial,sans-serif;color:#233d28;line-height:1.5"><h1>A new host profile was created</h1><p><strong>${hostName}</strong> created a host profile (${hostEmail}).</p><p><a href="${appUrl}/admin">Open administrator review</a></p></div>`,
      });
    }

    if (type === 'member_report_created') {
      const { data: report, error } = await service
        .from('member_reports')
        .select('id, reporter_id, category, details, created_at')
        .eq('id', resourceId)
        .maybeSingle();
      if (error || !report) return json({ error: 'Report not found' }, 404);
      if (!isTrustedServiceCall && report.reporter_id !== user?.id) {
        return json({ error: 'Unauthorized' }, 403);
      }

      const { data: reporterResult } = await service.auth.admin.getUserById(
        report.reporter_id
      );
      const reporterEmail = escapeHtml(
        reporterResult.user?.email?.trim() || 'No email available'
      );
      const category = escapeHtml(report.category);
      const reportDetails = escapeHtml(report.details).replace(/\n/g, '<br />');
      const reportTime = escapeHtml(
        new Intl.DateTimeFormat('en-US', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(report.created_at))
      );
      const supportReportsEmail =
        Deno.env.get('SUPPORT_REPORTS_TO_EMAIL') ?? 'support@rovah.dog';
      const { data: attachments, error: attachmentsError } = await service
        .from('member_report_attachments')
        .select('storage_path, sort_order')
        .eq('report_id', report.id)
        .order('sort_order')
        .limit(5);
      if (attachmentsError) {
        return json({ error: 'Unable to load report attachments' }, 500);
      }
      const attachmentPaths = (attachments ?? []).map(
        (attachment) => attachment.storage_path
      );
      const { data: signedAttachments, error: signedAttachmentsError } =
        attachmentPaths.length > 0
          ? await service.storage
              .from('member-report-attachments')
              .createSignedUrls(attachmentPaths, 7 * 24 * 60 * 60)
          : { data: [], error: null };
      if (signedAttachmentsError) {
        return json({ error: 'Unable to prepare report attachments' }, 500);
      }
      const attachmentLinks = (signedAttachments ?? [])
        .filter((attachment) => attachment.signedUrl)
        .map(
          (attachment, index) =>
            `<li><a href="${escapeHtml(attachment.signedUrl)}">View attachment ${index + 1}</a></li>`
        )
        .join('');
      const attachmentSection = attachmentLinks
        ? `<p><strong>Attachments:</strong></p><ol>${attachmentLinks}</ol><p style="font-size:12px;color:#666">Attachment links expire in seven days.</p>`
        : '';

      recipients.push({
        email: supportReportsEmail,
        subject: `New ROVAH ${report.category} report`,
        html: `<div style="font-family:Arial,sans-serif;color:#233d28;line-height:1.5;max-width:620px"><h1 style="font-size:22px">New private report</h1><p><strong>Category:</strong> ${category}<br /><strong>Submitted:</strong> ${reportTime}<br /><strong>Reporter:</strong> ${reporterEmail}</p><p><strong>Report details:</strong></p><div style="background:#f3f0e7;border-radius:8px;padding:14px">${reportDetails}</div>${attachmentSection}<p style="font-size:12px;color:#666">This private report is visible only to authorized ROVAH staff. Do not forward it outside the support process.</p></div>`,
      });
    }

    for (const recipient of recipients) {
      if (!resendApiKey) {
        console.error('Email notification is not configured');
        break;
      }
      const normalizedEmail = recipient.email.trim().toLowerCase();
      if (!normalizedEmail) continue;
      const { error: logError } = await service.from('app_email_notifications').insert({
        event_type: type,
        resource_id: resourceId,
        recipient_email: normalizedEmail,
      });
      if (logError) {
        if (logError.code === '23505') continue;
        console.error('Notification delivery log failed', logError.message);
        continue;
      }
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: `ROVAH <${fromEmail}>`, to: [normalizedEmail], subject: recipient.subject, html: recipient.html }),
      });
      if (!response.ok) {
        console.error('Resend rejected notification', await response.text());
        await service.from('app_email_notifications').delete().eq('event_type', type).eq('resource_id', resourceId).eq('recipient_email', normalizedEmail);
      }
    }

    for (const smsNotification of smsNotifications) {
      const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
      const authToken = Deno.env.get('TWILIO_AUTH_TOKEN');
      const from = toE164(Deno.env.get('TWILIO_FROM_NUMBER') ?? '');
      if (!accountSid || !authToken || !from) {
        console.error('SMS notification is not configured');
      } else {
        const smsRecipient = `sms:${smsNotification.recipient}`;
        const { error: smsLogError } = await service.from('app_email_notifications').insert({
          event_type: type,
          resource_id: resourceId,
          recipient_email: smsRecipient,
        });
        if (smsLogError?.code !== '23505') {
          if (smsLogError) {
            console.error('SMS notification delivery log failed', smsLogError.message);
          } else {
            const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
              method: 'POST',
              headers: {
                Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: new URLSearchParams({ To: smsNotification.recipient, From: from, Body: smsNotification.body }),
            });
            if (!response.ok) {
              console.error('Twilio rejected SMS notification', await response.text());
              await service.from('app_email_notifications').delete().eq('event_type', type).eq('resource_id', resourceId).eq('recipient_email', smsRecipient);
            }
          }
        }
      }
    }

    return json({ ok: true });
  } catch (error) {
    console.error('Non-blocking notification failed', error);
    return json({ ok: true, sent: false });
  }
});
