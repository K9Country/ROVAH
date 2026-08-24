import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { UnreadMessageIcon } from '../../components/unread-message-icon';
import { AttentionIndicator } from '../../components/attention-indicator';
import { HostPageGuide } from '../../components/host-page-guide';
import { SmsOptInPrompt } from '../../components/sms-opt-in-prompt';
import { colors, shadows } from '../../constants/theme';
import { getUnreadConversationIds } from '../../lib/messaging';
import { prepareImageUpload } from '../../lib/image-upload';
import { isIdentityVerificationEnabled } from '../../lib/identity-verification';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../services/auth-context';
import type { HostProfile } from '../../types/host-profile';
import type { PropertyConversation } from '../../types/messaging';
import type { Property } from '../../types/property';

type HostDashboardData = {
  profile: HostProfile | null;
  properties: (Property & {
    booking_count: number;
    booking_total: number;
    settled_booking_count: number;
    settled_host_earnings: number;
  })[];
  total_host_earnings: number;
};

function isJwtIssuedInFutureError(error: { message?: string } | null) {
  return error?.message?.toLowerCase().includes('jwt issued at future') ?? false;
}

export default function HostDashboardScreen() {
  const { session } = useAuth();
  const [dashboardData, setDashboardData] = useState<HostDashboardData>({
    profile: null,
    properties: [],
    total_host_earnings: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUploadingProfilePhoto, setIsUploadingProfilePhoto] = useState(false);
  const [isIdentityVerified, setIsIdentityVerified] = useState(false);
  const [unreadGuestMessagePropertyIds, setUnreadGuestMessagePropertyIds] = useState<string[]>([]);
  const [unreadReservationPropertyIds, setUnreadReservationPropertyIds] = useState<string[]>([]);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);

  const loadDashboard = useCallback(async (showLoading = true) => {
    if (!session?.user.id) {
      setDashboardData({ profile: null, properties: [], total_host_earnings: 0 });
      setIsIdentityVerified(false);
      setUnreadGuestMessagePropertyIds([]);
      setUnreadReservationPropertyIds([]);
      setIsLoading(false);
      return;
    }

    setErrorMessage(null);
    if (showLoading) setIsLoading(true);

    const loadHostingRecords = () =>
      Promise.all([
        supabase
          .from('host_profiles')
          .select('*')
          .eq('user_id', session.user.id)
          .maybeSingle(),
        supabase
          .from('properties')
          .select('*')
          .eq('host_id', session.user.id)
          .order('created_at', { ascending: false }),
      ]);

    let [profileResult, propertiesResult] =
      await loadHostingRecords();

    const initialError = profileResult.error ?? propertiesResult.error;
    if (isJwtIssuedInFutureError(initialError)) {
      const { error: refreshError } = await supabase.auth.refreshSession();

      if (!refreshError) {
        [profileResult, propertiesResult] =
          await loadHostingRecords();
      }
    }

    if (profileResult.error || propertiesResult.error) {
      const error = profileResult.error ?? propertiesResult.error;
      setErrorMessage(
        isJwtIssuedInFutureError(error)
          ? 'Your device clock may be out of sync. Turn on automatic date and time, then try again.'
          : error?.message ?? 'We could not load your hosting information. Please try again.'
      );
      setIsLoading(false);
      return;
    }

    const properties = (propertiesResult.data ?? []) as Property[];
    const propertyIds = properties.map((property) => property.id);
    const [bookingsResult, settlementsResult] = await Promise.all([
      propertyIds.length
        ? supabase
            .from('bookings')
            .select('id, property_id, total_amount')
            .eq('status', 'confirmed')
            .in('property_id', propertyIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('booking_payout_settlements')
        .select('booking_id, host_payout_amount')
        .eq('host_id', session.user.id)
        .eq('settlement_status', 'settled'),
    ]);

    if (bookingsResult.error || settlementsResult.error) {
      setErrorMessage(bookingsResult.error?.message ?? settlementsResult.error?.message ?? 'We could not load your earnings.');
      setIsLoading(false);
      return;
    }

    const settledPayoutByBooking = new Map(
      (settlementsResult.data ?? []).map((settlement) => [settlement.booking_id, Number(settlement.host_payout_amount ?? 0)]),
    );
    const bookingTotalsByProperty = (bookingsResult.data ?? []).reduce<Record<string, { count: number; total: number; settledCount: number; settledHostEarnings: number }>>((totals, booking) => {
      if (!booking.property_id) {
        return totals;
      }

      const current = totals[booking.property_id] ?? { count: 0, total: 0, settledCount: 0, settledHostEarnings: 0 };
      const settledPayout = settledPayoutByBooking.get(booking.id);
      totals[booking.property_id] = {
        count: current.count + 1,
        total: current.total + Number(booking.total_amount ?? 0),
        settledCount: current.settledCount + (settledPayout === undefined ? 0 : 1),
        settledHostEarnings: current.settledHostEarnings + (settledPayout ?? 0),
      };
      return totals;
    }, {});

    const propertiesWithBookingCounts = properties.map((property) => ({
      ...property,
      booking_count: bookingTotalsByProperty[property.id]?.count ?? 0,
      booking_total: bookingTotalsByProperty[property.id]?.total ?? 0,
      settled_booking_count: bookingTotalsByProperty[property.id]?.settledCount ?? 0,
      settled_host_earnings: bookingTotalsByProperty[property.id]?.settledHostEarnings ?? 0,
    }));

    setDashboardData({
      profile: profileResult.data as HostProfile | null,
      properties: propertiesWithBookingCounts,
      total_host_earnings: propertiesWithBookingCounts.reduce((total, property) => total + property.settled_host_earnings, 0),
    });
    const [conversationResult, reservationAlertResult, identityVerificationResult] = await Promise.all([
      supabase
        .from('property_conversations')
        .select('*')
        .eq('host_id', session.user.id),
      supabase
        .from('host_reservation_notifications')
        .select('property_id')
        .eq('host_id', session.user.id)
        .is('read_at', null),
      supabase
        .from('identity_verifications')
        .select('status')
        .eq('user_id', session.user.id)
        .maybeSingle(),
    ]);
    setIsIdentityVerified(identityVerificationResult.data?.status === 'verified');
    const conversationData = conversationResult.data;
    const conversations = (conversationData ?? []) as PropertyConversation[];
    const unreadIds = await getUnreadConversationIds(
      conversations,
      session.user.id
    );
    setUnreadGuestMessagePropertyIds([
      ...new Set(
        conversations
          .filter((conversation) => unreadIds.has(conversation.id))
          .map((conversation) => conversation.property_id)
          .filter((propertyId): propertyId is string => Boolean(propertyId)),
      ),
    ]);
    setUnreadReservationPropertyIds([
      ...new Set((reservationAlertResult.data ?? []).map((notification) => notification.property_id)),
    ]);
    setIsLoading(false);
  }, [session?.user.id]);

  useEffect(() => {
    void loadDashboard();
    const refreshInterval = setInterval(() => void loadDashboard(false), 15_000);
    return () => clearInterval(refreshInterval);
  }, [loadDashboard]);

  useEffect(() => {
    setSelectedPropertyId((current) =>
      dashboardData.profile?.active_property_id && dashboardData.properties.some(
        (property) => property.id === dashboardData.profile?.active_property_id
      )
        ? dashboardData.profile.active_property_id
        : current && dashboardData.properties.some((property) => property.id === current)
          ? current
        : dashboardData.properties[0]?.id ?? null
    );
  }, [dashboardData.profile?.active_property_id, dashboardData.properties]);

  const selectActiveProperty = async (propertyId: string) => {
    if (propertyId === selectedPropertyId) return;

    setSelectedPropertyId(propertyId);
    if (!session?.user.id) return;

    const { error } = await supabase
      .from('host_profiles')
      .update({ active_property_id: propertyId })
      .eq('user_id', session.user.id);

    if (error) {
      setErrorMessage('We could not save your active site. Please try again.');
      return;
    }

    setDashboardData((current) => ({
      ...current,
      profile: current.profile ? { ...current.profile, active_property_id: propertyId } : null,
    }));
  };

  const openReservations = async (property: Property) => {
    // Clear this site's current alert immediately so the dashboard does not
    // keep pulsing when the host returns. A later confirmed reservation gets
    // its own new notification and starts the alert again.
    setUnreadReservationPropertyIds((current) => current.filter((id) => id !== property.id));
    if (session?.user.id) {
      await supabase
        .from('host_reservation_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('host_id', session.user.id)
        .eq('property_id', property.id)
        .is('read_at', null);
    }
    router.push(`/host-reservations?propertyId=${property.id}&propertyName=${encodeURIComponent(property.name)}&view=upcoming` as never);
  };

  const fullName =
    dashboardData.profile?.full_name ??
    session?.user.user_metadata?.full_name ??
    '';
  const firstName = fullName.trim().split(' ')[0] || 'Host';
  const profileImageUrl = dashboardData.profile?.profile_image_path
    ? supabase.storage
        .from('host-profile-images')
        .getPublicUrl(dashboardData.profile.profile_image_path).data.publicUrl
    : null;
  const selectedProperty = dashboardData.properties.find((property) => property.id === selectedPropertyId) ?? null;
  const payoutReady = dashboardData.profile?.payout_status === 'active';

  const handleSignOut = async () => {
    try {
      setIsSigningOut(true);

      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        Alert.alert('Unable to sign out', error.message);
        return;
      }

      router.dismissAll();
      router.replace('/choose-path');
    } catch {
      Alert.alert(
        'Something went wrong',
        'We could not sign you out. Please try again.'
      );
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleSignOutAllDevices = () => {
    Alert.alert(
      'Sign out of all devices?',
      'This signs you out of ROVAH on this device and every other phone, tablet, and browser where this account is signed in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out everywhere',
          style: 'destructive',
          onPress: () => void (async () => {
            try {
              setIsSigningOut(true);
              const { error } = await supabase.auth.signOut({ scope: 'global' });
              if (error) throw error;
              router.dismissAll();
              router.replace('/choose-path');
            } catch (error) {
              Alert.alert('Unable to sign out everywhere', error instanceof Error ? error.message : 'Please try again.');
            } finally {
              setIsSigningOut(false);
            }
          })(),
        },
      ]
    );
  };

  const uploadProfilePhoto = async () => {
    if (!session?.user.id || isUploadingProfilePhoto) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo permission needed', 'Allow photo access to add your host photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled) return;

    try {
      setIsUploadingProfilePhoto(true);
      const asset = result.assets[0];
      const upload = await prepareImageUpload(asset, { maxDimension: 768, compress: 0.78 });
      // Use a new path for every replacement so the browser never reuses a cached prior photo.
      const path = `${session.user.id}/host-photo-${Date.now()}.${upload.extension}`;

      const { error: uploadError } = await supabase.storage
        .from('host-profile-images')
        .upload(path, upload.arrayBuffer, {
          contentType: upload.contentType,
          upsert: true,
        });
      if (uploadError) throw uploadError;

      const { error: profileError } = await supabase
        .from('host_profiles')
        .update({ profile_image_path: path })
        .eq('user_id', session.user.id);
      if (profileError) throw profileError;

      setDashboardData((current) => ({
        ...current,
        profile: current.profile
          ? { ...current.profile, profile_image_path: path }
          : current.profile,
      }));
    } catch (error) {
      Alert.alert(
        'Unable to upload photo',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsUploadingProfilePhoto(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centeredState}>
          <ActivityIndicator color={colors.forest} size="large" />
          <Text style={styles.stateText}>Loading your host dashboard...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centeredState}>
          <Text style={styles.stateTitle}>We could not load hosting</Text>
          <Text style={styles.stateText}>{errorMessage}</Text>
          <Pressable onPress={() => void loadDashboard()} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </Pressable>

        </View>
      </SafeAreaView>
    );
  }

  if (!dashboardData.profile) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centeredState}>
          <Text style={styles.stateTitle}>Start your hosting journey</Text>
          <Text style={styles.stateText}>
            Complete your host profile first, then you can create and manage private spaces.
          </Text>
          <Pressable onPress={() => router.replace('/host')} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Complete Host Profile</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.welcomeRow}>
          <View style={styles.welcomeContent}>
            <Text style={styles.title}>Welcome, {firstName}</Text>
            <Text style={styles.description}>
              Keep your private spaces clear, welcoming, and ready for guests.
            </Text>
          </View>
          <View style={styles.photoColumn}>
            <Pressable
              accessibilityLabel="Change host photo"
              accessibilityRole="button"
              onPress={() => void uploadProfilePhoto()}
              style={styles.profilePhotoFrame}
            >
              <Image
                accessibilityLabel={profileImageUrl ? `${firstName}'s host photo` : 'Default ROVAH profile image'}
                source={profileImageUrl ? { uri: profileImageUrl } : require('../../assets/images/k9-11.png')}
                style={styles.profilePhoto}
              />
            </Pressable>
            {isIdentityVerified ? <View accessibilityLabel="Identity verified" style={styles.hostIdentityBadge}><Text style={styles.hostIdentityBadgeCheck}>✓</Text><Text style={styles.hostIdentityBadgeText}>Identity verified</Text></View> : null}
          </View>
        </View>

        {isIdentityVerificationEnabled && !isIdentityVerified ? (
          <Pressable
            accessibilityLabel="Optional ID verification"
            accessibilityRole="button"
            onPress={() => router.push('/identity-verification' as never)}
            style={({ pressed }) => [styles.identityVerificationCard, pressed && styles.buttonPressed]}
          >
            <View style={styles.identityVerificationCopy}>
              <Text style={styles.identityVerificationEyebrow}>OPTIONAL TRUST & SAFETY</Text>
              <Text style={styles.identityVerificationTitle}>Verify your identity</Text>
              <Text style={styles.identityVerificationText}>Add a private status to your account. It is never required to host.</Text>
            </View>
            <Text style={styles.identityVerificationArrow}>›</Text>
          </Pressable>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitleNoMargin}>Your sites</Text>
        </View>

        {dashboardData.properties.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyCardTitle}>Your first space starts here</Text>
            <Text style={styles.emptyCardText}>
              Add the basics, then complete photos, arrival details, amenities, rules, and availability.
            </Text>
          </View>
        ) : (
          <>
            {dashboardData.properties.length > 1 ? (
              <SiteSwitcher
                onSelect={(propertyId) => void selectActiveProperty(propertyId)}
                payoutReady={payoutReady}
                properties={dashboardData.properties}
                selectedPropertyId={selectedProperty?.id ?? null}
                unreadGuestMessagePropertyIds={unreadGuestMessagePropertyIds}
                unreadReservationPropertyIds={unreadReservationPropertyIds}
              />
            ) : null}
          {dashboardData.properties.map((property) => property.id !== selectedProperty?.id ? null : (
            <View key={property.id} style={styles.propertyCard}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/property-draft/${property.id}` as never)}
                style={({ pressed }) => [styles.propertyMainAction, pressed && styles.buttonPressed]}
              >
                <View style={styles.propertyCardContent}>
                  <Text style={styles.propertyName}>{property.name}</Text>
                  <Text style={styles.propertyLocation}>
                    {property.city}, {property.state}
                  </Text>
                  <Text style={styles.propertyMeta}>
                    ${Number(property.price_per_hour).toFixed(0)} / hour{'  '}
                    {property.is_fully_fenced ? 'Fully fenced' : 'Fence details needed'}
                  </Text>
                </View>
                <SiteStatusBadge property={property} payoutReady={payoutReady} />
              </Pressable>

              <View style={styles.dashboardSection}>
                <Text style={styles.dashboardSectionEyebrow}>MANAGE YOUR PROPERTY</Text>
                <Text style={styles.dashboardSectionTitle}>Keep your listing accurate and send site-wide updates when guests need them.</Text>
                <DashboardAction label="Property Details" detail="Manage the listing, photos, hours, rules, and guest details." onPress={() => router.push(`/property-draft/${property.id}` as never)} />
                <DashboardAction label="Communicate With Your Guest" detail="Send a site-only broadcast to guests connected to this private space." onPress={() => router.push(`/host-guest-message?propertyId=${property.id}&propertyName=${encodeURIComponent(property.name)}` as never)} />
              </View>

              <HostPageGuide
                title="How to manage this property"
                intro="Use these tools whenever the site changes or a site-wide update will help guests plan their visit."
                steps={[
                  { title: 'Manage your property', text: 'Tap Property Management whenever a photo, rule, price, gate instruction, amenity, or available time changes. Guests should always see the same information they will find when they arrive.' },
                  { title: 'Send a site message', text: 'Tap Communicate With Your Guest when you need to send one update about this site, such as a gate reminder or a weather change. Read the message before you send it.' },
                ]}
              />

              <View style={styles.dashboardSection}>
                <Text style={styles.dashboardSectionEyebrow}>GROW YOUR SITE</Text>
                <Text style={styles.dashboardSectionTitle}>Help new guests find your private space and make repeat visits easy.</Text>
                <DashboardAction label="Get Discovered" detail="Share a $2.00 site message with eligible new local members." onPress={() => router.push(`/local-promotions?propertyId=${property.id}` as never)} />
                <DashboardAction label="Subscriptions" detail="Create, modify, or end repeat-visit packages for this site." onPress={() => router.push(`/subscriptions/${property.id}` as never)} />
              </View>

              <HostPageGuide
                title="How to grow this site"
                intro="Use these tools to introduce your private space to new guests and encourage the right guests to return."
                steps={[
                  { title: 'Get discovered', text: 'Tap Get Discovered to see how many new guests live within 50 miles of this site. Write one short message, preview it, and pay $2 only when guests are available. ROVAH sends the promotion after Stripe confirms the payment.' },
                  { title: 'Set up subscriptions', text: 'Tap Subscriptions to make a repeat-visit package. Choose the number of visits, the price, and whether new guests can still buy it. Ending an offer stops new purchases; it does not take away visits that guests already paid for.' },
                ]}
              />

              <View style={styles.dashboardSection}>
                <Text style={styles.dashboardSectionEyebrow}>GUEST MANAGEMENT</Text>
                <Text style={styles.dashboardSectionTitle}>Manage reservations, welcome guests, send messages, and review guest experiences for {property.name}.</Text>
              <View style={styles.propertyTools}>
                <PropertyTool
                  icon={'\u{1F4C5}'}
                  label="Reservations"
                  detail="View upcoming visits, completed visits, and your site schedule."
                  imageSource={require('../../assets/images/host-reservations-icon.png')}
                  hasUnread={unreadReservationPropertyIds.includes(property.id)}
                  pulseForUnread
                  onPress={() => void openReservations(property)}
                />
                <PropertyTool
                  icon={'\u{1F4AC}'}
                  label="Messages"
                  detail="Communicate with guests"
                  imageSource={require('../../assets/images/host-messages-icon.png')}
                  hasUnread={unreadGuestMessagePropertyIds.includes(property.id)}
                  onPress={() => router.push(`/host-messages?propertyId=${property.id}` as never)}
                />
                <PropertyTool
                  icon={'\u{1F4CC}'}
                  label="Guest Welcome Message"
                  detail="Automatically send your saved message after a reservation is confirmed."
                  imageSource={require('../../assets/images/host-welcome-message-icon.png')}
                  onPress={() => router.push(`/host-welcome-message?propertyId=${property.id}&propertyName=${encodeURIComponent(property.name)}` as never)}
                />
                <PropertyTool
                  icon={'\u{2B50}'}
                  label="Site Reviews"
                  detail="Read guest feedback about this private space."
                  imageSource={require('../../assets/images/host-site-reviews-icon.png')}
                  onPress={() => router.push(`/host-reviews?propertyId=${property.id}&propertyName=${encodeURIComponent(property.name)}` as never)}
                />
                <PropertyTool
                  icon={'\u{1F465}'}
                  label="Guest Reviews"
                  detail="Review completed guests and view feedback shared by other hosts."
                  imageSource={require('../../assets/images/host-guest-reviews-icon.png')}
                  onPress={() => router.push(`/host-reviews?propertyId=${property.id}&propertyName=${encodeURIComponent(property.name)}&view=guest_records` as never)}
                />
              </View>
              </View>

              <HostPageGuide
                title="How to manage visits at this site"
                intro="These tools belong only to the site shown above. They help you prepare for each visit and learn from it afterward."
                steps={[
                  { title: 'Check reservations first', text: 'Tap Reservations before a visit. Read the date, time, guest name, dog details, and any arrival notes. Use the site schedule to make sure two guests are not expected at the same time.' },
                  { title: 'Use Messages for questions', text: 'Tap Messages to answer a guest or send a polite update. Keep messages about the visit, the dogs, and the private space so everyone has a clear record.' },
                  { title: 'Read site reviews', text: 'Tap Site Reviews after guests visit. Their comments can show what is working well and what needs to be clearer, cleaner, or safer.' },
                  { title: 'Review completed guests fairly', text: 'Tap Guest Reviews after a visit is complete. Write only what you personally know about that visit. You can also view the host-only track record before you write a review.' },
                ]}
              />
              {false && property.is_published ? (
                <Pressable
                  accessibilityLabel={`Promote ${property.name}`}
                  accessibilityRole="button"
                  onPress={() => router.push(`/local-promotions?propertyId=${property.id}` as never)}
                  style={({ pressed }) => [styles.promotePropertyButton, pressed && styles.buttonPressed]}
                >
                  <Text style={styles.promotePropertyButtonIcon}>✦</Text>
                  <View style={styles.promotePropertyCopy}>
                    <Text style={styles.promotePropertyButtonText}>Promote Your Spot</Text>
                    <Text style={styles.promotePropertyButtonDetail}>Reach eligible members within 50 miles for $2.00</Text>
                  </View>
                  <Text style={styles.promotePropertyArrow}>›</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          </>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/create-property')}
          style={({ pressed }) => [styles.primaryButton, styles.addPrivateSpaceButton, pressed && styles.buttonPressed]}
        >
          <Text style={styles.primaryButtonText}>Add a Private Space</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/host-payments')}
          style={({ pressed }) => [styles.payoutSetupCard, pressed && styles.buttonPressed]}
        >
          <View style={styles.payoutSetupCopy}>
            <Text style={styles.payoutSetupEyebrow}>CONTINUE TO GROW YOUR INCOME</Text>
            <Text style={styles.payoutSetupTitle}>{payoutReady ? 'Stripe payouts are ready' : 'Set Up Stripe Payouts'}</Text>
            <Text style={styles.payoutSetupText}>
              {payoutReady
                ? 'Your secure payout account is connected. Approved sites can accept paid reservations.'
                : 'Complete secure Stripe setup to receive money from reservations. ROVAH never stores your bank or tax details.'}
            </Text>
          </View>
          <Text style={styles.payoutSetupArrow}>›</Text>
        </Pressable>

        <View style={styles.reviewNotice}>
          <Text style={styles.reviewNoticeTitle}>When a site can go live</Text>
          <Text style={styles.reviewNoticeText}>A private space stays unavailable for reservations until a ROVAH administrator approves it and Stripe payouts are ready.</Text>
        </View>

        <Text style={styles.sectionTitle}>Earnings</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/host-payments')}
          style={({ pressed }) => [styles.earningsCard, pressed && styles.buttonPressed]}
        >
          <View>
            <Text style={styles.earningsLabel}>TOTAL HOST EARNINGS</Text>
            <Text style={styles.earningsValue}>${dashboardData.total_host_earnings.toFixed(2)}</Text>
            <Text style={styles.earningsText}>
              Final Stripe payouts from every property are combined here.
            </Text>
          </View>
          <Text style={styles.earningsAction}>View payouts {'>'}</Text>
        </Pressable>

        <HostPageGuide
          title="How payments and earnings work"
          intro="Stripe handles money safely. ROVAH does not store your bank details."
          steps={[
            { title: 'Finish Stripe setup', text: 'If this page says Set Up Stripe Payouts, tap it and follow the steps from Stripe. Stripe needs this information before it can send earnings to your bank account.' },
            { title: 'Read the earnings number', text: 'The Earnings card combines final settled Stripe payouts for your host account. Tap View payouts to see reservation-by-reservation details and payout status.' },
            { title: 'Know when a site is ready', text: 'A site can accept paid reservations only after a ROVAH administrator approves it and Stripe payouts are ready. If either step is missing, finish that step before sharing the site.' },
          ]}
        />

        <Text style={[styles.sectionTitle, styles.sectionTitleAfterGuide]}>Analytics</Text>
        {dashboardData.properties.length === 0 ? (
          <View style={styles.analyticsEmptyCard}>
            <Text style={styles.analyticsEmptyText}>
              Add a private space to begin tracking clicks and bookings.
            </Text>
          </View>
        ) : (
          dashboardData.properties.filter((property) => property.id === selectedProperty?.id).map((property) => {
            const viewCount = property.view_count ?? 0;
            const bookingCount = property.booking_count ?? 0;
            const averageHostEarnings = property.settled_booking_count ? property.settled_host_earnings / property.settled_booking_count : 0;
            const conversionText = viewCount > 0
              ? `${Math.round((bookingCount / viewCount) * 100)}% of clicks became bookings`
              : 'Clicks will appear here once guests open your listing';

            return (
              <Pressable accessibilityRole="button" key={`analytics-${property.id}`} onPress={() => router.push(`/host-analytics?propertyId=${property.id}&propertyName=${encodeURIComponent(property.name)}` as never)} style={({ pressed }) => [styles.propertyAnalyticsCard, pressed && styles.buttonPressed]}>
                <Text style={styles.propertyAnalyticsName}>{property.name}</Text>
                <View style={styles.propertyAnalyticsRow}>
                  <View style={styles.analyticsMetricBlock}>
                    <Text style={styles.analyticsMetricValue}>{viewCount}</Text>
                    <Text style={styles.analyticsMetricLabel}>Clicks</Text>
                  </View>
                  <View style={styles.analyticsMetricBlock}>
                    <Text style={styles.analyticsMetricValue}>{bookingCount}</Text>
                    <Text style={styles.analyticsMetricLabel}>Bookings</Text>
                  </View>
                  <View style={styles.analyticsMetricBlock}>
                    <Text style={styles.analyticsMetricValue}>${averageHostEarnings.toFixed(2)}</Text>
                    <Text style={styles.analyticsMetricLabel}>Avg. settled earnings</Text>
                  </View>
                </View>
                <Text style={styles.analyticsHint}>{conversionText}</Text>
                <Text style={styles.analyticsAction}>View detailed analytics</Text>
              </Pressable>
            );
          })
        )}

        <HostPageGuide
          title="How to understand analytics"
          intro="Analytics tells you what guests did after they saw your listing. It is a simple way to see what needs attention."
          steps={[
            { title: 'Look at clicks', text: 'Clicks count the times guests opened the listing. If clicks are low, improve the first photo, title, and description, or try a local promotion.' },
            { title: 'Look at bookings', text: 'Bookings count confirmed visits. If guests click but do not book, check that the price, photos, rules, and availability are easy to understand.' },
            { title: 'Use the details button', text: 'Tap View detailed analytics to see more information for the selected site. Change one small thing at a time so you can tell what helped.' },
          ]}
        />

        <View style={styles.hostGuide}>
          <Text style={styles.hostGuideTitle}>How to use your Host Dashboard</Text>
          <Text style={styles.hostGuideIntro}>Use this dashboard to manage the selected site, prepare it for guests, and choose your next action.</Text>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>1</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Set up your property</Text>
              <Text style={styles.hostGuideStepText}>Add the basics, clear site photos, arrival details, rules, amenities, and available hours.</Text>
            </View>
          </View>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>2</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Submit for ROVAH review</Text>
              <Text style={styles.hostGuideStepText}>Save the required details, then submit the site for ROVAH review. A site becomes live only after ROVAH approval and secure Stripe payouts are ready.</Text>
            </View>
          </View>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>3</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Upcoming visitors</Text>
              <Text style={styles.hostGuideStepText}>Open Reservations to review upcoming visits, attending dogs, arrival details, and the site schedule. If a payment needs attention, open the reservation or Payments page to see the next step.</Text>
            </View>
          </View>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>4</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Previous visitors</Text>
              <Text style={styles.hostGuideStepText}>After a completed visit, use Guest Reviews to review the guest and see feedback shared by other hosts. Use Site Reviews to read feedback the guest left about this private space.</Text>
            </View>
          </View>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>5</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Keep your listing current</Text>
              <Text style={styles.hostGuideStepText}>Use Make Your Site Stand Out to update photos, hours, rules, amenities, rate, and listing details.</Text>
            </View>
          </View>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>6</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Offer a Special / Gift when needed</Text>
              <Text style={styles.hostGuideStepText}>In Messages, choose Special / Gift to send a site-specific Special Discount or Courtesy Waiver to one guest.</Text>
            </View>
          </View>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>7</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Use messages and analytics to improve</Text>
              <Text style={styles.hostGuideStepText}>Reply in Messages, use Communicate With Your Guest for site updates, and review analytics to improve the listing.</Text>
            </View>
          </View>
          <View style={styles.hostGuideStep}>
            <Text style={styles.hostGuideNumber}>8</Text>
            <View style={styles.hostGuideCopy}>
              <Text style={styles.hostGuideStepTitle}>Reach new local members</Text>
              <Text style={styles.hostGuideStepText}>Use Get Discovered to review the eligible 50-mile audience and message, then confirm the $2 promotion for the selected site.</Text>
            </View>
          </View>
        </View>

        <View style={styles.accountSection}>
          <Text style={styles.accountLabel}>SIGNED IN AS</Text>
          <Text style={styles.accountEmail}>{session?.user.email}</Text>

          <Pressable
            accessibilityRole="button"
            disabled={isSigningOut}
            onPress={() => void handleSignOut()}
            style={({ pressed }) => [
              styles.signOutButton,
              pressed && styles.buttonPressed,
              isSigningOut && styles.buttonDisabled,
            ]}
          >
            {isSigningOut ? (
              <ActivityIndicator color="#8A4F17" />
            ) : (
              <Text style={styles.signOutButtonText}>Sign Out</Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={isSigningOut}
            onPress={handleSignOutAllDevices}
            style={({ pressed }) => [
              styles.signOutEverywhereButton,
              pressed && styles.buttonPressed,
              isSigningOut && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.signOutEverywhereText}>Sign Out of All Devices</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/legal' as never)}
          style={styles.trustSafetyLink}
        >
          <Text style={styles.trustSafetyLinkTitle}>Legal Library</Text>
          <Text style={styles.trustSafetyLinkText}>Terms, privacy, safety, pricing, and marketplace policies</Text>
        </Pressable>

      </ScrollView>
      <SmsOptInPrompt profileKind="host" userId={session?.user.id} />
    </SafeAreaView>
  );
}

function getSiteStatus(property: Property, payoutReady: boolean) {
  if (property.approval_status === 'draft') {
    return { label: 'Draft', tone: 'inactive' as const };
  }

  if (property.approval_status === 'pending') {
    return { label: 'Submitted for Review', tone: 'pending' as const };
  }

  if (property.approval_status === 'declined') {
    return { label: 'Changes Requested', tone: 'inactive' as const };
  }

  if (property.approval_status === 'approved' && !payoutReady) {
    return { label: 'Payout Setup Needed', tone: 'pending' as const };
  }

  if (property.is_published && !property.is_temporarily_closed) {
    return { label: 'Live', tone: 'live' as const };
  }

  return { label: 'Inactive', tone: 'inactive' as const };
}

function SiteStatusBadge({ property, compact = false, payoutReady }: { property: Property; compact?: boolean; payoutReady: boolean }) {
  const status = getSiteStatus(property, payoutReady);

  return (
    <View accessibilityLabel={`Site status: ${status.label}`} style={[styles.siteStatusBadge, compact && styles.siteStatusBadgeCompact, status.tone === 'live' ? styles.siteStatusLive : status.tone === 'pending' ? styles.siteStatusPending : styles.siteStatusInactive]}>
      <Text style={[styles.siteStatusText, compact && styles.siteStatusTextCompact]}>{status.label}</Text>
    </View>
  );
}

function SiteSwitcher({
  onSelect,
  payoutReady,
  properties,
  selectedPropertyId,
  unreadGuestMessagePropertyIds,
  unreadReservationPropertyIds,
}: {
  onSelect: (propertyId: string) => void;
  payoutReady: boolean;
  properties: Property[];
  selectedPropertyId: string | null;
  unreadGuestMessagePropertyIds: string[];
  unreadReservationPropertyIds: string[];
}) {
  const { width } = useWindowDimensions();
  const stackOnPhone = width < 600;
  const buttons = properties.map((property) => (
    <SiteSwitcherButton
      fullWidth={stackOnPhone}
      hasGuestNotification={unreadGuestMessagePropertyIds.includes(property.id) || unreadReservationPropertyIds.includes(property.id)}
      key={`site-${property.id}`}
      onPress={() => onSelect(property.id)}
      payoutReady={payoutReady}
      property={property}
      selected={selectedPropertyId === property.id}
    />
  ));

  return stackOnPhone
    ? <View style={[styles.siteSwitcher, styles.siteSwitcherStacked]}>{buttons}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.siteSwitcher}>{buttons}</ScrollView>;
}

function SiteSwitcherButton({
  fullWidth = false,
  hasGuestNotification,
  onPress,
  payoutReady,
  property,
  selected,
}: {
  fullWidth?: boolean;
  hasGuestNotification: boolean;
  onPress: () => void;
  payoutReady: boolean;
  property: Property;
  selected: boolean;
}) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(pulse);
    pulse.value = hasGuestNotification
      ? withRepeat(
          withSequence(
            withTiming(1, { duration: 700 }),
            withTiming(0, { duration: 700 }),
          ),
          -1,
          false,
        )
      : withTiming(0, { duration: 160 });

    return () => cancelAnimation(pulse);
  }, [hasGuestNotification, pulse]);

  const notificationStyle = useAnimatedStyle(() => ({
    backgroundColor: hasGuestNotification
      ? interpolateColor(pulse.value, [0, 1], ['#FCEDEB', '#E69A91'])
      : selected ? colors.forest : colors.warmWhite,
    borderColor: hasGuestNotification
      ? interpolateColor(pulse.value, [0, 1], ['#C45C53', '#8F2821'])
      : selected ? colors.forest : colors.border,
  }));

  return (
    <Animated.View style={[styles.siteSwitchButton, fullWidth && styles.siteSwitchButtonFullWidth, notificationStyle]}>
      <Pressable
        accessibilityLabel={hasGuestNotification ? `New guest update for ${property.name}. Select site.` : `Select ${property.name}`}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.siteSwitchButtonPressable, pressed && styles.buttonPressed]}
      >
        <Text numberOfLines={2} style={[styles.siteSwitchText, selected && !hasGuestNotification && styles.siteSwitchTextSelected, hasGuestNotification && styles.siteSwitchTextNotification]}>{property.name}</Text>
        <SiteStatusBadge compact property={property} payoutReady={payoutReady} />
      </Pressable>
    </Animated.View>
  );
}

function PropertyTool({
  icon,
  imageSource,
  label,
  detail,
  hasUnread = false,
  pulseForUnread = false,
  onPress,
}: {
  icon: string;
  imageSource?: number;
  label: string;
  detail: string;
  hasUnread?: boolean;
  pulseForUnread?: boolean;
  onPress: () => void;
}) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(pulse);
    pulse.value = hasUnread && pulseForUnread
      ? withRepeat(
          withSequence(
            withTiming(1, { duration: 700 }),
            withTiming(0, { duration: 700 }),
          ),
          -1,
          false,
        )
      : withTiming(0, { duration: 160 });

    return () => cancelAnimation(pulse);
  }, [hasUnread, pulse, pulseForUnread]);

  const unreadCardStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(pulse.value, [0, 1], [colors.cream, '#D99B84']),
    borderColor: interpolateColor(pulse.value, [0, 1], [colors.border, '#A63E35']),
  }));

  return (
    <Animated.View style={[styles.propertyTool, unreadCardStyle]}>
      <Pressable
        accessibilityLabel={hasUnread ? `New ${label === 'Reservations' ? 'reservation' : 'message'}. Open ${label}.` : label}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.propertyToolPressable, pressed && styles.buttonPressed]}
      >
        <View style={styles.propertyToolIconWrap}>
          {imageSource ? (
            <View style={styles.propertyToolArtworkWrap}>
              <Image source={imageSource} style={styles.propertyToolArtwork} />
              <AttentionIndicator
                active={hasUnread}
                label={label === 'Reservations' ? 'New reservation' : 'New message'}
              />
            </View>
          ) : label === 'Guest Messages' || label === 'Messages' ? (
            <UnreadMessageIcon hasUnread={hasUnread} size="small" />
          ) : (
            <Text style={styles.propertyToolIcon}>{icon}</Text>
          )}
        </View>
        <View style={styles.propertyToolCopy}>
          <Text style={styles.propertyToolLabel}>{label}</Text>
          <Text style={styles.propertyToolDetail}>{detail}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function DashboardAction({
  label,
  detail,
  onPress,
}: {
  label: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.growthAction, pressed && styles.buttonPressed]}>
      <View style={styles.growthActionCopy}>
        <Text style={styles.growthActionLabel}>{label}</Text>
        <Text style={styles.growthActionDetail}>{detail}</Text>
      </View>
      <Text style={styles.growthActionArrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.cream },
  container: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 96 },
  centeredState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  eyebrow: { color: colors.brown, fontSize: 12, fontWeight: '900', letterSpacing: 1.4, marginBottom: 7 },
  title: { color: colors.forest, fontSize: 30, fontWeight: '900', lineHeight: 36, marginBottom: 10 },
  description: { color: colors.muted, fontSize: 16, lineHeight: 23, marginBottom: 20 },
  welcomeRow: { alignItems: 'flex-start', flexDirection: 'row', marginBottom: 12 },
  welcomeContent: { flex: 1, paddingRight: 12 },
  photoColumn: { alignItems: 'center', width: 118 },
  profilePhotoFrame: { alignItems: 'center', backgroundColor: colors.lightGreen, borderColor: colors.brown, borderRadius: 48, borderWidth: 2, height: 96, justifyContent: 'center', overflow: 'hidden', width: 96 },
  profilePhoto: { height: '100%', width: '100%' },
  hostIdentityBadge: { alignItems: 'center', backgroundColor: '#3169A8', borderColor: '#27568A', borderRadius: 11, borderWidth: 1, flexDirection: 'row', gap: 5, justifyContent: 'center', marginTop: 7, maxWidth: 112, paddingHorizontal: 7, paddingVertical: 6 },
  hostIdentityBadgeCheck: { color: '#E04444', fontSize: 13, fontWeight: '900' },
  hostIdentityBadgeText: { color: '#FFFFFF', flexShrink: 1, fontSize: 11, fontWeight: '900', lineHeight: 14, textAlign: 'center' },
  stateTitle: { color: colors.forest, fontSize: 25, fontWeight: '900', textAlign: 'center' },
  stateText: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 12, textAlign: 'center' },
  primaryButton: { alignItems: 'center', backgroundColor: colors.brown, borderRadius: 14, justifyContent: 'center', marginTop: 4, minHeight: 56, paddingHorizontal: 20 },
  primaryButtonText: { color: colors.warmWhite, fontSize: 16, fontWeight: '900' },
  adminButton: { alignItems: 'center', borderColor: colors.forest, borderRadius: 14, borderWidth: 1, justifyContent: 'center', marginTop: 10, minHeight: 48, paddingHorizontal: 20 },
  adminButtonText: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  secondaryButton: { alignItems: 'center', borderColor: colors.forest, borderRadius: 14, borderWidth: 1, justifyContent: 'center', marginTop: 18, minHeight: 54, paddingHorizontal: 20 },
  secondaryButtonText: { color: colors.forest, fontSize: 16, fontWeight: '800' },
  buttonPressed: { opacity: 0.76 },
  buttonDisabled: { opacity: 0.55 },
  addPrivateSpaceButton: { backgroundColor: colors.forest, marginBottom: 7, marginTop: 12 },
  payoutSetupCard: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 18, flexDirection: 'row', marginTop: 5, padding: 17 },
  payoutSetupCopy: { flex: 1, paddingRight: 12 },
  payoutSetupEyebrow: { color: '#D8E8C8', fontSize: 10, fontWeight: '900', letterSpacing: 1.05 },
  payoutSetupTitle: { color: colors.warmWhite, fontSize: 18, fontWeight: '900', marginTop: 5 },
  payoutSetupText: { color: '#EEF5E9', fontSize: 13, lineHeight: 19, marginTop: 5 },
  payoutSetupArrow: { color: colors.warmWhite, fontSize: 30, fontWeight: '600' },
  identityVerificationCard: { alignItems: 'center', backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, flexDirection: 'row', marginBottom: 16, padding: 17 },
  identityVerificationCopy: { flex: 1, paddingRight: 12 },
  identityVerificationEyebrow: { color: colors.brown, fontSize: 10, fontWeight: '900', letterSpacing: 1.05 },
  identityVerificationTitle: { color: colors.forest, fontSize: 18, fontWeight: '900', marginTop: 5 },
  identityVerificationText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  identityVerificationArrow: { color: colors.brown, fontSize: 30, fontWeight: '600' },
  reviewNotice: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 14, borderWidth: 1, marginTop: 8, padding: 14 },
  reviewNoticeTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  reviewNoticeText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  sectionHeader: { marginBottom: 12, marginTop: 18 },
  sectionTitle: { color: colors.forest, fontSize: 21, fontWeight: '900', marginTop: 28, marginBottom: 12 },
  sectionTitleAfterGuide: { marginTop: 16 },
  sectionTitleNoMargin: { color: colors.forest, fontSize: 21, fontWeight: '900' },
  siteSwitcher: { gap: 8, paddingBottom: 12 },
  siteSwitcherStacked: { backgroundColor: colors.lightGreen, borderColor: '#C4D2B6', borderRadius: 18, borderWidth: 1, padding: 10, width: '100%' },
  siteSwitchButton: { borderRadius: 999, borderWidth: 1, maxWidth: 300, minHeight: 46, overflow: 'hidden' },
  siteSwitchButtonFullWidth: { alignSelf: 'stretch', maxWidth: undefined },
  siteSwitchButtonPressable: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center', minHeight: 46, paddingHorizontal: 15, paddingVertical: 5 },
  siteSwitchText: { color: colors.forest, flexShrink: 1, fontSize: 14, fontWeight: '800', lineHeight: 17, textAlign: 'center' },
  siteSwitchTextSelected: { color: colors.warmWhite },
  siteSwitchTextNotification: { color: '#7A201B' },
  emptyCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, padding: 18 },
  emptyCardTitle: { color: colors.forest, fontSize: 17, fontWeight: '900', marginBottom: 6 },
  emptyCardText: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  propertyCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, marginBottom: 0, overflow: 'hidden' },
  propertyMainAction: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', padding: 16 },
  propertyCardContent: { flex: 1, paddingRight: 12 },
  propertyName: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  propertyLocation: { color: colors.muted, fontSize: 14, marginTop: 4 },
  propertyMeta: { color: colors.olive, fontSize: 13, fontWeight: '700', marginTop: 9 },
  propertyAction: { color: colors.brown, fontSize: 13, fontWeight: '900', marginTop: 12 },
  dashboardSection: { borderTopColor: colors.border, borderTopWidth: 1, marginTop: 16, paddingTop: 16 },
  dashboardSectionEyebrow: { color: colors.brown, fontSize: 22, fontWeight: '900', letterSpacing: 1.1, lineHeight: 27, marginHorizontal: 16 },
  dashboardSectionTitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginHorizontal: 16, marginTop: 5, marginBottom: 10 },
  growthAction: { alignItems: 'center', borderTopColor: colors.border, borderTopWidth: 1, flexDirection: 'row', minHeight: 62, paddingHorizontal: 16 },
  growthActionCopy: { flex: 1 },
  growthActionLabel: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  growthActionDetail: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  growthActionArrow: { color: colors.brown, fontSize: 23, fontWeight: '700', marginLeft: 10 },
  propertyTools: { borderTopColor: colors.border, borderTopWidth: 1, gap: 16, padding: 16 },
  propertyTool: { backgroundColor: '#FFFFFF', borderColor: colors.olive, borderRadius: 18, borderWidth: 1, overflow: 'hidden', ...shadows.card },
  propertyToolPressable: { alignItems: 'center', backgroundColor: '#FFFFFF', flexDirection: 'row', minHeight: 92, paddingHorizontal: 15, paddingVertical: 14 },
  propertyToolIconWrap: { alignItems: 'center', justifyContent: 'center', marginRight: 16, minHeight: 34, minWidth: 34 },
  propertyToolIcon: { fontSize: 27 },
  propertyToolArtworkWrap: { height: 68, position: 'relative', width: 68 },
  propertyToolArtwork: { height: 68, resizeMode: 'contain', width: 68 },
  propertyToolUnreadBadge: { borderColor: '#A63E35', position: 'absolute', right: -7, top: -7 },
  propertyToolCopy: { flex: 1 },
  propertyToolLabel: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  propertyToolDetail: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 4 },
  messageGuestsButton: { alignItems: 'center', borderColor: colors.forest, borderRadius: 14, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', marginBottom: 5, marginHorizontal: 15, marginTop: 7, minHeight: 52 },
  messageGuestsButtonIcon: { fontSize: 18, marginRight: 8 },
  messageGuestsButtonText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  promotePropertyButton: { alignItems: 'center', backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 14, borderWidth: 1, flexDirection: 'row', marginHorizontal: 15, marginTop: 10, minHeight: 70, paddingHorizontal: 14 },
  promotePropertyButtonIcon: { color: colors.brown, fontSize: 23, marginRight: 10 },
  promotePropertyCopy: { flex: 1 },
  promotePropertyButtonText: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  promotePropertyButtonDetail: { color: colors.muted, fontSize: 12, marginTop: 3 },
  promotePropertyArrow: { color: colors.brown, fontSize: 28, fontWeight: '600' },
  earningsCard: { alignItems: 'center', backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', padding: 18 },
  earningsLabel: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  earningsValue: { color: colors.forest, fontSize: 28, fontWeight: '900', marginTop: 5 },
  earningsText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5, maxWidth: 210 },
  earningsAction: { color: colors.brown, fontSize: 13, fontWeight: '900', paddingLeft: 12 },
  analyticsEmptyCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 16, borderWidth: 1, padding: 15 },
  analyticsEmptyText: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  propertyAnalyticsCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, marginBottom: 10, padding: 15 },
  propertyAnalyticsName: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  propertyAnalyticsRow: { flexDirection: 'row', gap: 12, marginTop: 14 },
  analyticsMetricBlock: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 14, borderWidth: 1, flex: 1, padding: 12 },
  analyticsMetricValue: { color: colors.forest, fontSize: 22, fontWeight: '900' },
  analyticsMetricLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 4 },
  analyticsHint: { color: colors.olive, fontSize: 13, lineHeight: 18, marginTop: 10, fontWeight: '700' },
  analyticsAction: { color: colors.brown, fontSize: 13, fontWeight: '900', marginTop: 12, textDecorationLine: 'underline' },
  hostGuide: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, marginTop: 18, padding: 17 },
  hostGuideTitle: { color: colors.forest, fontSize: 19, fontWeight: '900' },
  hostGuideIntro: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 5 },
  hostGuideStep: { flexDirection: 'row', marginTop: 16 },
  hostGuideNumber: { alignItems: 'center', backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 13, borderWidth: 1, color: colors.forest, fontSize: 13, fontWeight: '900', height: 26, lineHeight: 24, marginRight: 10, textAlign: 'center', width: 26 },
  hostGuideCopy: { flex: 1 },
  hostGuideStepTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  hostGuideStepText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  propertyMetric: { flex: 1 },
  propertyMetricValue: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  propertyMetricLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', marginTop: 3 },
  siteStatusBadge: { alignSelf: 'flex-start', borderRadius: 999, marginTop: 10, paddingHorizontal: 9, paddingVertical: 5 },
  siteStatusBadgeCompact: { alignSelf: 'center', marginTop: 4, paddingHorizontal: 7, paddingVertical: 3 },
  siteStatusLive: { backgroundColor: '#DFF4E4' },
  siteStatusPending: { backgroundColor: '#FFF0D1' },
  siteStatusInactive: { backgroundColor: '#E4E5E2' },
  siteStatusText: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  siteStatusTextCompact: { fontSize: 9 },
  mainEntryLink: { alignItems: 'center', justifyContent: 'center', marginTop: 28, minHeight: 46 },
  mainEntryLinkText: { color: colors.brown, fontSize: 14, fontWeight: '900', textDecorationLine: 'underline' },
  trustSafetyLink: { alignItems: 'center', marginTop: 28, paddingHorizontal: 20, paddingVertical: 12 },
  pricingLink: { marginTop: 6 },
  privacyLink: { marginTop: 6 },
  trustSafetyLinkTitle: { color: colors.forest, fontSize: 15, fontWeight: '900', textDecorationLine: 'underline' },
  trustSafetyLinkText: { color: colors.muted, fontSize: 12, marginTop: 4, textAlign: 'center' },
  accountSection: { alignItems: 'center', marginTop: 30 },
  accountLabel: { color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  accountEmail: { color: colors.forest, fontSize: 14, marginTop: 5, marginBottom: 12 },
  signOutButton: { alignItems: 'center', justifyContent: 'center', borderColor: colors.brown, borderRadius: 12, borderWidth: 1, minHeight: 46, minWidth: 130, paddingHorizontal: 22 },
  signOutButtonText: { color: colors.brown, fontSize: 15, fontWeight: '800' },
  signOutEverywhereButton: { alignItems: 'center', justifyContent: 'center', marginTop: 10, minHeight: 42, paddingHorizontal: 12 },
  signOutEverywhereText: { color: colors.muted, fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
});
