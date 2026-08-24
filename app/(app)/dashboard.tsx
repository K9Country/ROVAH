import * as ImagePicker from 'expo-image-picker';
import { Image as ExpoImage } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
 
import { UnreadMessageIcon } from '../../components/unread-message-icon';
import { HostFeedbackButton } from '../../components/host-feedback-button';
import { SiteReviewsButton } from '../../components/site-reviews-button';
import { colors, shadows, typography } from '../../constants/theme';
import { memberUi } from '../../constants/member-ui';
import { HostPageGuide } from '../../components/host-page-guide';
import { SmsOptInPrompt } from '../../components/sms-opt-in-prompt';
import { getUnreadConversationIds } from '../../lib/messaging';
import { clearExplicitMemberSignOut, markExplicitMemberSignOut } from '../../lib/member-entry';
import { prepareImageUpload } from '../../lib/image-upload';
import { supabase } from '../../lib/supabase';
import { getPendingSiteReviews } from '../../lib/site-reviews';
import { isIdentityVerificationEnabled } from '../../lib/identity-verification';
import { useAuth } from '../../services/auth-context';
import type { PropertyConversation } from '../../types/messaging';
 
type DashboardAction = {
  title: string;
  description: string;
  icon: string;
  route?: string;
};

type MemoryPhoto = {
  path: string;
  url: string;
};
type SubscriptionPass = { id: string; property_id: string; credit_hours_total: number; credit_hours_remaining: number; expires_at: string; properties: { name: string } | null };
type GuestPromotionNotification = {
  id: string;
  property_id: string;
  message: string;
  properties: { name: string } | { name: string }[] | null;
};
 
const dashboardActions: DashboardAction[] = [
{
  title: 'Choose Your Place to Unleash',
  description: 'Search private spaces near you.',
  icon: '🔍',
  route: '/search',
},
  {
    title: 'Followed Sites',
    description: 'Return to private spaces you follow.',
    icon: '✓',
    route: '/favorites',
  },
  {
    title: 'Unleashed',
    description: 'View upcoming and previous visits.',
    icon: '📅',
    route: '/reservations',
  },
  {
    title: 'Messages',
    description: 'Communicate with property hosts.',
    icon: '💬',
    route: '/messages',
  },
  {
    title: 'Parent Profile',
    description: 'Manage your account and preferences.',
    icon: '⚙',
    route: '/profile',
  },
  {
    title: 'Dog Profiles',
    description: 'Add and manage profiles for your dogs.',
    icon: '🐾',
    route: '/dog-profiles',
  },
  {
    title: 'Everything Dogs',
    description: 'Resources, Services, and Must-haves for your Dog',
    icon: '🐶',
    route: '/everything-dogs',
  },
];
 
export default function DashboardScreen() {
  const { session } = useAuth();
  const { profileSaved } = useLocalSearchParams<{ profileSaved?: string }>();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [hasUnreadMessages, setHasUnreadMessages] = useState(false);
  const [hasUnreadHostFeedback, setHasUnreadHostFeedback] = useState(false);
  const [hasPendingSiteReviews, setHasPendingSiteReviews] = useState(false);
  const [isIdentityVerified, setIsIdentityVerified] = useState(false);
  const [memories, setMemories] = useState<MemoryPhoto[]>([]);
  const [activeMemoryIndex, setActiveMemoryIndex] = useState(0);
  const [selectedMemory, setSelectedMemory] = useState<MemoryPhoto | null>(null);

  const [hasLoadedMemories, setHasLoadedMemories] = useState(false);
  const [isLoadingMemories, setIsLoadingMemories] = useState(false);
  const [isUploadingMemories, setIsUploadingMemories] = useState(false);
  const [memoryStatus, setMemoryStatus] = useState('');
  const [subscriptionPasses, setSubscriptionPasses] = useState<SubscriptionPass[]>([]);
  const [promotionNotifications, setPromotionNotifications] = useState<GuestPromotionNotification[]>([]);

  const loadSubscriptionPasses = useCallback(async () => {
    if (!session?.user.id) { setSubscriptionPasses([]); return; }
    const { data } = await supabase.from('member_loyalty_passes')
      .select('id, property_id, credit_hours_total, credit_hours_remaining, expires_at, properties(name)')
      .eq('member_id', session.user.id)
      .eq('status', 'active').gt('credit_hours_remaining', 0).gt('expires_at', new Date().toISOString());
    setSubscriptionPasses((data ?? []).map((pass) => ({ ...pass, properties: Array.isArray(pass.properties) ? pass.properties[0] ?? null : pass.properties })) as SubscriptionPass[]);
  }, [session?.user.id]);

  const loadPromotionNotifications = useCallback(async () => {
    if (!session?.user.id) {
      setPromotionNotifications([]);
      return;
    }

    const { data } = await supabase
      .from('local_promotions')
      .select('id, property_id, message, properties(name)')
      .eq('status', 'active')
      .order('created_at', { ascending: false });
    setPromotionNotifications((data ?? []) as GuestPromotionNotification[]);
  }, [session?.user.id]);

  const loadUnreadMessages = useCallback(async () => {
    if (!session?.user.id) {
      setHasUnreadMessages(false);
      return;
    }

    const { data } = await supabase
      .from('property_conversations')
      .select('*')
      .eq('guest_id', session.user.id);
    const unreadConversationIds = await getUnreadConversationIds(
      (data ?? []) as PropertyConversation[],
      session.user.id
    );
    setHasUnreadMessages(unreadConversationIds.size > 0);
  }, [session?.user.id]);

  const loadMemories = useCallback(async () => {
    if (!session?.user.id) {
      setMemories([]);
      setIsLoadingMemories(false);
      setHasLoadedMemories(true);
      return;
    }

    setIsLoadingMemories(true);
    setMemoryStatus('');

    try {
      const { data: files, error: listError } = await supabase.storage
        .from('guest-memories')
        .list(session.user.id, { limit: 12, sortBy: { column: 'created_at', order: 'desc' } });

      if (listError) {
        setMemoryStatus('We could not load your memories.');
        return;
      }

      const paths = (files ?? [])
        .filter((file) => file.name)
        .map((file) => `${session.user.id}/${file.name}`);

      if (!paths.length) {
        setMemories([]);
        return;
      }

      const { data: signedUrls, error: signedUrlError } = await supabase.storage
        .from('guest-memories')
        .createSignedUrls(paths, 60 * 60);

      if (signedUrlError) {
        setMemoryStatus('We could not load your memories.');
        return;
      }

      setMemories(
        (signedUrls ?? [])
          .map((file, index) => ({ path: paths[index], url: file.signedUrl }))
          .filter((file): file is MemoryPhoto => Boolean(file.url))
      );
    } catch {
      setMemoryStatus('We could not load your memories.');
    } finally {
      setHasLoadedMemories(true);
      setIsLoadingMemories(false);
    }
  }, [session?.user.id]);

  const loadIdentityVerificationStatus = useCallback(async () => {
    if (!session?.user.id) {
      setIsIdentityVerified(false);
      return;
    }

    const { data } = await supabase
      .from('identity_verifications')
      .select('status')
      .eq('user_id', session.user.id)
      .maybeSingle();
    setIsIdentityVerified(data?.status === 'verified');
  }, [session?.user.id]);

  useEffect(() => {
    void loadMemories();
  }, [loadMemories]);

  useEffect(() => {
    if (memories.length < 2) {
      setActiveMemoryIndex(0);
      return;
    }

    setActiveMemoryIndex((current) => current % memories.length);
    const rotation = setInterval(() => {
      setActiveMemoryIndex((current) => (current + 1) % memories.length);
    }, 5_000);

    return () => clearInterval(rotation);
  }, [memories.length]);

  const loadUnreadHostFeedback = useCallback(async () => {
    if (!session?.user.id) {
      setHasUnreadHostFeedback(false);
      return;
    }

    const { data } = await supabase
      .from('booking_reviews')
      .select('id')
      .eq('reviewee_id', session.user.id)
      .eq('review_type', 'host_to_guest')
      .is('guest_feedback_viewed_at', null)
      .limit(1);
    setHasUnreadHostFeedback((data?.length ?? 0) > 0);
  }, [session?.user.id]);

  const loadPendingSiteReviews = useCallback(async () => {
    if (!session?.user.id) {
      setHasPendingSiteReviews(false);
      return;
    }

    try {
      const pendingReviews = await getPendingSiteReviews(session.user.id);
      setHasPendingSiteReviews(pendingReviews.length > 0);
    } catch {
      // The dedicated screen gives a useful retry message. The dashboard must
      // not show a false red work-to-do alert if its read fails.
      setHasPendingSiteReviews(false);
    }
  }, [session?.user.id]);

  useEffect(() => {
    void loadUnreadMessages();
    void loadIdentityVerificationStatus();
    void loadUnreadHostFeedback();
    void loadPendingSiteReviews();
    void loadSubscriptionPasses();
    void loadPromotionNotifications();
    const refreshInterval = setInterval(
      () => {
        void loadUnreadMessages();
        void loadIdentityVerificationStatus();
        void loadUnreadHostFeedback();
        void loadPendingSiteReviews();
        void loadSubscriptionPasses();
        void loadPromotionNotifications();
      },
      15_000
    );
    return () => clearInterval(refreshInterval);
  }, [loadIdentityVerificationStatus, loadPendingSiteReviews, loadPromotionNotifications, loadSubscriptionPasses, loadUnreadHostFeedback, loadUnreadMessages]);

  useFocusEffect(useCallback(() => {
    void loadPendingSiteReviews();
    void loadIdentityVerificationStatus();
    void loadSubscriptionPasses();
    void loadPromotionNotifications();
  }, [loadIdentityVerificationStatus, loadPendingSiteReviews, loadPromotionNotifications, loadSubscriptionPasses]));

  const handleNavigation = (route: string) => {
    router.push(route as never);
  };

  const uploadMemories = async (assets: ImagePicker.ImagePickerAsset[]) => {
    if (!session?.user.id || !assets.length) return;

    try {
      setIsUploadingMemories(true);
      await Promise.all(
        assets.map(async (asset, index) => {
          const upload = await prepareImageUpload(asset, { maxDimension: 1920, compress: 0.8 });
          const path = `${session.user.id}/${Date.now()}-${index}.${upload.extension}`;
          const { error } = await supabase.storage
            .from('guest-memories')
            .upload(path, upload.arrayBuffer, {
              contentType: upload.contentType,
              upsert: false,
            });
          if (error) throw error;
        })
      );
      await loadMemories();
    } catch {
      setMemoryStatus('We could not upload those photos. Please try again.');
    } finally {
      setIsUploadingMemories(false);
    }
  };

  const addMemories = async () => {
    setMemoryStatus('');
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      mediaTypes: ['images'],
      quality: 0.8,
      selectionLimit: 10,
    });
    if (!result.canceled) await uploadMemories(result.assets);
  };

  const takeMemoryPhoto = async () => {
    if (!session?.user.id || isUploadingMemories) return;

    setMemoryStatus('');
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setMemoryStatus('Camera permission is needed to take a memory photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled) await uploadMemories(result.assets);
  };

  const memberActions = dashboardActions.slice(1);
 
  const handleSignOut = async () => {
    try {
      setIsSigningOut(true);

      await markExplicitMemberSignOut();
 
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        await clearExplicitMemberSignOut();
        Alert.alert('Unable to sign out', error.message);
        return;
      }
 
      router.dismissAll();
      router.replace('/choose-path');
    } catch {
      await clearExplicitMemberSignOut();
      Alert.alert(
        'Something went wrong',
        'We could not sign you out. Please try again.'
      );
    } finally {
      setIsSigningOut(false);
    }
  };
 
  return (
    <View style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Image
            accessibilityLabel="ROVAH private places, lasting memories, freedom for dogs"
            resizeMode="contain"
            source={require('../../assets/images/rovah-member-dashboard-unleash.png')}
            style={styles.k9HeaderImage}
          />
        </View>

        <View style={styles.dashboardContent}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose Your Place to Unleash"
          onPress={() => handleNavigation('/search')}
          style={({ pressed }) => [
            styles.featureCard,
            pressed && styles.cardPressed,
          ]}
        >
          <View style={styles.featureContent}>
            <Text style={styles.featureTitle}>Choose Your Place to Unleash</Text>
            <Text style={styles.featureDescription}>
              Discover secure outdoor properties where your family and dog can relax without crowds or unfamiliar dogs.
            </Text>
            <Text style={styles.featureLink}>Search properties →</Text>
          </View>
        </Pressable>

        {isIdentityVerificationEnabled ? (
          <Pressable
            accessibilityLabel="Optional ID verification"
            accessibilityRole="button"
            onPress={() => handleNavigation('/identity-verification')}
            style={({ pressed }) => [styles.identityVerificationCard, pressed && styles.cardPressed]}
          >
            <View style={styles.identityVerificationCopy}>
              <Text style={styles.identityVerificationEyebrow}>OPTIONAL TRUST & SAFETY</Text>
              <Text style={styles.identityVerificationTitle}>{isIdentityVerified ? 'Identity verified' : 'Verify your identity'}</Text>
              <Text style={styles.identityVerificationText}>{isIdentityVerified ? 'Your optional identity verification is complete.' : 'Add a private verification status to your ROVAH account. It is never required to book.'}</Text>
            </View>
            <Text style={styles.identityVerificationArrow}>›</Text>
          </Pressable>
        ) : null}

        {promotionNotifications.map((promotion) => {
          const property = Array.isArray(promotion.properties) ? promotion.properties[0] : promotion.properties;
          return (
            <Pressable
              accessibilityHint="Opens this promoted private space"
              accessibilityLabel={`View nearby private space ${property?.name ?? ''}`}
              accessibilityRole="button"
              key={promotion.id}
              onPress={() => {
                void supabase.rpc('record_local_promotion_engagement', {
                  p_promotion_id: promotion.id,
                  p_action: 'opened',
                });
                handleNavigation(`/property/${promotion.property_id}`);
              }}
              style={({ pressed }) => [styles.promotionNotificationCard, pressed && styles.cardPressed]}
            >
              <Text style={styles.promotionNotificationEyebrow}>NEW NEARBY PRIVATE SPACE</Text>
              <Text style={styles.promotionNotificationTitle}>{property?.name ?? 'A ROVAH private space'}</Text>
              <Text numberOfLines={3} style={styles.promotionNotificationMessage}>{promotion.message}</Text>
              <Text style={styles.promotionNotificationLink}>View property →</Text>
            </Pressable>
          );
        })}

        {subscriptionPasses.map((pass) => (
          <Pressable key={pass.id} accessibilityRole="button" onPress={() => handleNavigation(`/property/${pass.property_id}`)} style={styles.subscriptionCard}>
            <Text style={styles.subscriptionEyebrow}>SUBSCRIPTION VISITS REMAINING</Text>
            <Text style={styles.subscriptionSite}>{pass.properties?.name ?? 'Your private space'}</Text>
            <Text style={styles.subscriptionCount}>{Number(pass.credit_hours_remaining)} of {Number(pass.credit_hours_total)} visits remaining</Text>
            <Text style={styles.subscriptionNote}>Subscription reservations use 1 visit credit. $0 due.</Text>
          </Pressable>
        ))}

        <View style={styles.grid}>
          {memberActions.map((action) => (
            <Pressable
              accessibilityRole="button"
              key={action.title}
              onPress={() => action.route && handleNavigation(action.route)}
              style={({ pressed }) => [
                styles.actionCard,
                action.title === 'Everything Dogs' && styles.everythingDogsActionCard,
                pressed && styles.cardPressed,
              ]}
            >
              <View style={styles.actionStack}>
                <View style={[styles.actionIconSlot, action.title === 'Everything Dogs' && styles.everythingDogsIconSlot]}>
                  {action.title === 'Messages' ? (
                    <UnreadMessageIcon
                      hasUnread={hasUnreadMessages}
                      imageSource={require('../../assets/images/member-messages-icon.jpg')}
                      size="small"
                      style={styles.actionMessageIcon}
                    />
                  ) : action.title === 'Followed Sites' ? (
                    <Image
                      accessibilityLabel="Followed Sites"
                      resizeMode="contain"
                      source={require('../../assets/images/member-followed-sites-icon.png')}
                      style={styles.followedSitesImage}
                    />
                  ) : action.title === 'Dog Profiles' ? (
                    <Image
                      accessibilityLabel="Dog Profiles"
                      resizeMode="contain"
                      source={require('../../assets/images/member-dog-profiles-icon.jpg')}
                      style={styles.dogProfilesImage}
                    />
                  ) : action.title === 'Parent Profile' ? (
                    <Image
                      accessibilityLabel="Parent Profile"
                      resizeMode="contain"
                      source={require('../../assets/images/member-parent-profile-icon.jpg')}
                      style={styles.parentProfileImage}
                    />
                  ) : action.title === 'Unleashed' ? (
                    <Image
                      accessibilityLabel="Unleashed"
                      resizeMode="contain"
                      source={require('../../assets/images/member-reservations-icon.jpg')}
                      style={styles.reservationsImage}
                    />
                  ) : action.title === 'Everything Dogs' ? (
                    <Image
                      accessibilityLabel="Everything Dogs"
                      resizeMode="contain"
                      source={require('../../assets/images/member-everything-dogs-icon.jpg')}
                      style={styles.everythingDogsImage}
                    />
                  ) : (
                    <Text style={[styles.actionIcon, action.title === 'Followed Sites' && styles.favoriteActionIcon]}>{action.icon}</Text>
                  )}
                </View>

                <View style={styles.actionCopy}>
                  <Text style={styles.actionTitle}>{action.title}</Text>
                  <Text
                    numberOfLines={2}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    style={styles.actionDescription}
                  >
                    {action.description}
                  </Text>
                </View>
              </View>
            </Pressable>
          ))}
        </View>

        <View style={styles.memoriesSection}>
          <View style={styles.memoriesHeader}>
            <View style={styles.memoriesCopy}>
              <Text style={styles.memoriesTitle}>Unleashed Memories</Text>
              <Text style={styles.memoriesDescription}>Keep your favorite Unleashed moments from visits with your dog.</Text>
            </View>
            <Pressable
              accessibilityLabel="Upload memory photos"
              accessibilityRole="button"
              disabled={isUploadingMemories}
              onPress={() => void addMemories()}
              style={[styles.uploadMemoriesButton, isUploadingMemories && styles.buttonDisabled]}
            >
              {isUploadingMemories ? <ActivityIndicator color={colors.warmWhite} /> : <Text style={styles.uploadMemoriesButtonText}>+ Upload</Text>}
            </Pressable>
            <Pressable
              accessibilityHint="Opens your camera so you can take and upload a memory photo"
              accessibilityLabel="Take a memory photo"
              accessibilityRole="button"
              disabled={isUploadingMemories}
              onPress={() => void takeMemoryPhoto()}
              style={[styles.cameraMemoriesButton, isUploadingMemories && styles.buttonDisabled]}
            >
              {isUploadingMemories ? (
                <ActivityIndicator color={colors.warmWhite} />
              ) : (
                <View style={styles.cameraIcon}>
                  <View style={styles.cameraIconTop} />
                  <View style={styles.cameraIconLens} />
                </View>
              )}
            </Pressable>
          </View>

          {isLoadingMemories ? (
            <View style={styles.memoriesEmpty}><ActivityIndicator color={colors.forest} /></View>
          ) : !hasLoadedMemories ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadMemories()}
              style={styles.memoriesEmpty}
            >
              <Text style={styles.memoriesEmptyText}>View your saved Unleashed memories</Text>
            </Pressable>
          ) : memories.length ? (
            <>
              <Pressable
                accessibilityHint="Opens this memory photo full screen"
                accessibilityLabel={`View memory photo ${activeMemoryIndex + 1} of ${memories.length} full screen`}
                accessibilityRole="button"
                onPress={() => setSelectedMemory(memories[activeMemoryIndex])}
                style={styles.memoryCarousel}
              >
                <ExpoImage
                  accessibilityLabel="A saved memory from a ROVAH visit"
                  allowDownscaling
                  cachePolicy="memory-disk"
                  contentFit="contain"
                  source={{ uri: memories[activeMemoryIndex].url }}
                  style={styles.memoryImage}
                  transition={300}
                />
                <View pointerEvents="none" style={styles.memoryCounter}>
                  <Text style={styles.memoryCounterText}>{activeMemoryIndex + 1} of {memories.length}</Text>
                </View>
              </Pressable>
              <View style={styles.memoryDots}>
                {memories.map((memory, index) => <View key={memory.path} style={[styles.memoryDot, index === activeMemoryIndex && styles.memoryDotActive]} />)}
              </View>
              <Text style={styles.memoryHint}>Photos rotate automatically. Tap a photo to view it full screen.</Text>
            </>
          ) : (
            <View style={styles.memoriesEmpty}><Text style={styles.memoriesEmptyText}>Add photos from your favorite Unleashed moments together.</Text></View>
          )}

          {memoryStatus ? <Text style={styles.memoryStatus}>{memoryStatus}</Text> : null}
        </View>

        <Modal
          animationType="fade"
          onRequestClose={() => setSelectedMemory(null)}
          transparent
          visible={Boolean(selectedMemory)}
        >
          <View style={styles.memoryViewer}>
            {selectedMemory ? <ExpoImage cachePolicy="memory-disk" contentFit="contain" source={{ uri: selectedMemory.url }} style={styles.memoryViewerImage} /> : null}
            <Pressable accessibilityLabel="Close full screen memory photo" accessibilityRole="button" onPress={() => setSelectedMemory(null)} style={styles.memoryViewerClose}>
              <Text style={styles.memoryViewerCloseText}>Close</Text>
            </Pressable>
          </View>
        </Modal>

        <View style={styles.feedbackReviewsArea}>
          <HostFeedbackButton
            hasUnread={hasUnreadHostFeedback}
            onPress={() => handleNavigation('/host-feedback')}
          />
          <SiteReviewsButton
            hasPendingReviews={hasPendingSiteReviews}
            onPress={() => handleNavigation('/site-reviews')}
          />
        </View>

        <View style={styles.memberDashboardGuide}>
        <HostPageGuide
          title="How to use your Member Dashboard"
          intro="Follow these steps to keep your account ready, reserve a private space, and manage every visit."
          tone="forest"
          steps={[
            { title: 'Keep profiles ready', text: 'Complete Parent Profile and add every dog that may attend a visit before you reserve.' },
            { title: 'Choose your place to Unleash', text: 'Open Choose Your Place to Unleash to browse available private spaces. Review the site details, rules, amenities, arrival information, and rate before choosing a visit.' },
            { title: 'Choose a visit time', text: 'Select an available date, start time, end time, and every dog attending. A courtesy waiver, when available, can only be used at the host site that issued it.' },
            { title: 'Choose regular or subscription use', text: 'A regular visit is charged one hour before it starts. A subscription is paid when you purchase it, is not refundable, and provides visits only at the host site until it expires at 10:00 p.m. local site time on its final day.' },
            { title: 'Confirm and manage visits', text: 'Review the details, then confirm. Use My Unleashes to see upcoming plans, completed visits, your subscription balance, or cancellations. A regular-rate visit may be cancelled more than one hour before it starts; no charge has been collected, so no refund is needed.' },
            { title: 'Review and message', text: 'Open Messages when you need to contact a host. After a completed visit, use Site Reviews when it appears to share your feedback about the property.' },
            { title: 'Explore Everything Dogs', text: 'Open Everything Dogs to browse dog services and products whenever you are ready.' },
          ]}
        />
        </View>
 
        <View style={styles.accountSection}>
          <Text style={styles.accountLabel}>SIGNED IN AS</Text>
 
          <Text style={styles.accountEmail}>
            {session?.user.email}
          </Text>
 
          <Pressable
            accessibilityRole="button"
            disabled={isSigningOut}
            onPress={handleSignOut}
            style={({ pressed }) => [
              styles.signOutButton,
              pressed && styles.cardPressed,
              isSigningOut && styles.buttonDisabled,
            ]}
          >
            {isSigningOut ? (
              <ActivityIndicator color={colors.red} />
            ) : (
              <Text style={styles.signOutButtonText}>Sign Out</Text>
            )}
          </Pressable>

          <View style={styles.accountLinksRow}>
            <Pressable accessibilityRole="link" onPress={() => router.push('/support' as never)} style={styles.accountLink}>
              <Text style={styles.accountLinkText}>Help & Support</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => router.push('/settings' as never)} style={styles.accountLink}>
              <Text style={styles.accountLinkText}>Settings & Privacy</Text>
            </Pressable>
          </View>
        </View>

        {profileSaved === 'true' ? (
          <View accessibilityRole="alert" style={styles.profileSavedBanner}>
            <Text style={styles.profileSavedTitle}>Profile saved</Text>
            <Text style={styles.profileSavedText}>Your member profile is complete and ready for your next Unleash.</Text>
          </View>
        ) : null}
        <Pressable accessibilityRole="link" onPress={() => router.push('/legal' as never)} style={styles.trustSafetyLink}>
          <Text style={styles.trustSafetyLinkTitle}>Legal Library</Text>
          <Text style={styles.trustSafetyLinkText}>Terms, privacy, safety, pricing, and marketplace policies</Text>
        </Pressable>
        </View>
      </ScrollView>
      <SmsOptInPrompt profileKind="guest" userId={session?.user.id} />
    </View>
  );
}
 
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F2E8DC',
  },
 
  container: {
    paddingTop: 0,
    paddingBottom: 0,
  },
 
  // Match the square guest-dashboard artwork without leaving empty space below it.
  header: { aspectRatio: 1, backgroundColor: '#F2E8DC', marginTop: -13, width: '100%' },
  dashboardContent: { marginTop: -25, paddingBottom: 96, paddingHorizontal: 20 },

  userIntro: { marginBottom: 16, paddingHorizontal: 2 },
 
  memberName: { color: colors.brown, fontFamily: typography.display, fontSize: 44, fontWeight: '900', marginTop: 0 },
 
  headerDescription: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 0,
  },
 
  k9HeaderImage: { height: '100%', width: '100%' },
  profileSavedBanner: { backgroundColor: colors.lightGreen, borderColor: '#C4D2B6', borderRadius: 18, borderWidth: 1, marginBottom: 16, padding: 16 },
  profileSavedTitle: { color: colors.forest, fontSize: 17, fontWeight: '900', marginBottom: 4 },
  profileSavedText: { color: colors.muted, fontSize: 14, lineHeight: 20 },

  featureCard: {
    backgroundColor: colors.forest,
    borderColor: '#315738',
    borderRadius: 18,
    borderWidth: 1,
    // Keep the featured reservation card separated from either the
    // subscription card or the first dashboard-card row.
    marginBottom: 12,
    marginTop: -32,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...shadows.card,
    zIndex: 1,
  },
 
  featureContent: {
    flex: 1,
  },
 
  featureTitle: {
    color: colors.warmWhite,
    fontSize: 19,
    fontWeight: '900',
    marginBottom: 6,
  },
 
  featureDescription: {
    color: colors.cream,
    fontSize: 13,
    lineHeight: 19,
  },
 
  featureLink: {
    color: '#F0B56F',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 8,
  },
  promotionNotificationCard: { backgroundColor: '#EDF1E5', borderColor: '#8DA078', borderRadius: 18, borderWidth: 1, marginBottom: 12, padding: 16, ...shadows.card },
  promotionNotificationEyebrow: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  promotionNotificationTitle: { color: colors.forest, fontSize: 19, fontWeight: '900', marginTop: 5 },
  promotionNotificationMessage: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 7 },
  promotionNotificationLink: { color: colors.brown, fontSize: 14, fontWeight: '900', marginTop: 10 },
  identityVerificationCard: { alignItems: 'center', backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, flexDirection: 'row', marginBottom: 12, padding: 17, ...shadows.card },
  identityVerificationCopy: { flex: 1, paddingRight: 12 },
  identityVerificationEyebrow: { color: colors.brown, fontSize: 10, fontWeight: '900', letterSpacing: 1.05 },
  identityVerificationTitle: { color: colors.forest, fontSize: 18, fontWeight: '900', marginTop: 5 },
  identityVerificationText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  identityVerificationArrow: { color: colors.brown, fontSize: 30, fontWeight: '600' },

  sectionTitle: {
    color: colors.forest,
    fontSize: 21,
    fontWeight: '900',
    marginBottom: 14,
  },

  accountLinksRow: { alignItems: 'center', marginTop: 20 },
  accountLink: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 6 },
  accountLinkText: {
    color: colors.brown,
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  trustSafetyLink: { alignItems: 'center', marginTop: 30, paddingHorizontal: 20, paddingVertical: 12 },
  pricingLink: { marginTop: 6 },
  privacyLink: { marginTop: 6 },
  trustSafetyLinkTitle: { color: colors.forest, fontSize: 15, fontWeight: '900', textDecorationLine: 'underline' },
  trustSafetyLinkText: { color: colors.muted, fontSize: 12, marginTop: 4, textAlign: 'center' },
 
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  subscriptionCard: { backgroundColor: colors.lightGreen, borderColor: colors.forest, borderRadius: 18, borderWidth: 1, marginBottom: 12, marginTop: 0, padding: 16, ...shadows.card },
  subscriptionEyebrow: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  subscriptionSite: { color: colors.forest, fontSize: 18, fontWeight: '900', marginTop: 5 },
  subscriptionCount: { color: colors.forest, fontSize: 22, fontWeight: '900', marginTop: 8 },
  subscriptionNote: { color: colors.muted, fontSize: 13, fontWeight: '700', lineHeight: 19, marginTop: 5 },

  memoriesSection: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, marginTop: 14, padding: 15, ...shadows.card },
  feedbackReviewsArea: { gap: 18, marginTop: 18 },
  // The guide itself has a 12px top margin, so 6px here keeps all three dashboard actions 18px apart.
  memberDashboardGuide: { marginTop: 6 },
  memoriesHeader: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 13 },
  memoriesCopy: { flex: 1 },
  memoriesTitle: { color: colors.forest, fontSize: 19, fontWeight: '900', marginBottom: 3 },
  memoriesDescription: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  uploadMemoriesButton: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 11, justifyContent: 'center', minHeight: 42, paddingHorizontal: 13 },
  uploadMemoriesButtonText: { color: colors.gold, fontSize: 14, fontWeight: '900' },
  cameraMemoriesButton: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 11, height: 42, justifyContent: 'center', width: 42 },
  cameraIcon: { borderColor: colors.gold, borderRadius: 4, borderWidth: 1.8, height: 16, justifyContent: 'center', position: 'relative', width: 22 },
  cameraIconTop: { backgroundColor: colors.gold, borderTopLeftRadius: 2, borderTopRightRadius: 2, height: 3, left: 4, position: 'absolute', top: -5, width: 8 },
  cameraIconLens: { alignSelf: 'center', borderColor: '#F0B56F', borderRadius: 5, borderWidth: 1.6, height: 9, width: 9 },
  memoryCarousel: { backgroundColor: '#FFFFFF', borderColor: colors.forest, borderRadius: 13, borderWidth: 1, height: 220, overflow: 'hidden', position: 'relative', width: '100%' },
  memoryImage: { height: '100%', width: '100%' },
  memoryCounter: { backgroundColor: 'rgba(25, 55, 31, 0.78)', borderRadius: 12, bottom: 10, paddingHorizontal: 9, paddingVertical: 4, position: 'absolute', right: 10 },
  memoryCounterText: { color: colors.warmWhite, fontSize: 12, fontWeight: '900' },
  memoryDots: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'center', marginTop: 9 },
  memoryDot: { backgroundColor: '#C9CEC4', borderRadius: 3, height: 6, width: 6 },
  memoryDotActive: { backgroundColor: colors.forest, width: 18 },
  memoryHint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 8, textAlign: 'center' },
  memoriesEmpty: { alignItems: 'center', backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 13, borderStyle: 'dashed', borderWidth: 1, justifyContent: 'center', minHeight: 180, padding: 18 },
  memoriesEmptyText: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  memoryStatus: { color: colors.red, fontSize: 13, fontWeight: '700', marginTop: 10 },
  memoryViewer: { alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.94)', flex: 1, justifyContent: 'center', padding: 18 },
  memoryViewerImage: { height: '88%', width: '100%' },
  memoryViewerClose: { alignItems: 'center', backgroundColor: colors.warmWhite, borderRadius: 18, justifyContent: 'center', marginTop: 12, minHeight: 42, paddingHorizontal: 20 },
  memoryViewerCloseText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
 
  actionCard: {
    alignItems: 'flex-start',
    width: '48.5%',
    minHeight: 116,
    backgroundColor: colors.warmWhite,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
    marginBottom: 0,
    ...shadows.card,
    justifyContent: 'center',
  },
  everythingDogsActionCard: { backgroundColor: colors.warmWhite, borderColor: colors.brown, borderWidth: 2 },

  actionIcon: {
    fontSize: 29,
    height: 32,
    lineHeight: 32,
  },
  dogProfilesImage: {
    height: 32,
    width: 32,
  },
  parentProfileImage: { height: 32, width: 32 },
  reservationsImage: { height: 32, width: 32 },
  followedSitesImage: { height: 32, width: 32 },
  everythingDogsImage: { height: 37, width: 60 },
  favoriteActionIcon: {
    color: colors.red,
  },

  actionMessageIcon: {},
  actionStack: { flex: 1, width: '100%' },
  actionIconSlot: { alignItems: 'flex-start', height: 32, justifyContent: 'flex-start', marginBottom: 5, width: 32 },
  everythingDogsIconSlot: { height: 37, marginBottom: 3, width: 60 },
  actionCopy: { marginTop: 'auto', width: '100%' },
 
  actionTitle: { ...memberUi.cardTitle, marginBottom: 0 },
 
  actionDescription: { ...memberUi.cardDescription, fontSize: 11, lineHeight: 14, marginTop: 3, minHeight: 28 },
 
  cardPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.99 }],
  },
 
  accountSection: {
    alignItems: 'center',
    marginTop: 30,
  },
 
  accountLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
 
  accountEmail: {
    color: colors.forest,
    fontSize: 14,
    marginTop: 5,
    marginBottom: 12,
  },
 
  signOutButton: {
    minHeight: 46,
    minWidth: 130,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.red,
    paddingHorizontal: 22,
  },
 
  signOutButtonText: {
    color: colors.red,
    fontSize: 15,
    fontWeight: '800',
  },
 
  buttonDisabled: {
    opacity: 0.6,
  },

});
