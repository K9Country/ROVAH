import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../../constants/theme';
import { HostPageGuide } from '../../components/host-page-guide';
import { prepareImageUpload } from '../../lib/image-upload';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../services/auth-context';

type PropertyOption = { id: string; name: string; site_address: string; city: string; state: string; postal_code: string };
type LocalPromotion = {
  id: string;
  property_id: string;
  message: string;
  status: 'draft' | 'pending_payment' | 'active' | 'expired' | 'rejected' | 'failed' | 'cancelled';
  amount_cents: number;
  image_path: string | null;
  image_url?: string | null;
  eligible_member_count: number;
  delivered_count: number;
  viewed_count: number;
  property_open_count: number;
  created_at: string;
  ends_at: string | null;
  moderation_status: 'pending' | 'approved' | 'rejected';
};
type HostPromotionNotification = { id: string; title: string; body: string };

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error && 'message' in error && typeof error.message === 'string') return error.message;
  return fallback;
}

const samples = [
  'Give your dog room to run, sniff, and play in a private outdoor space. Reserve your visit today.',
  'A quiet private space is open nearby. Choose a time that works for you and your dog.',
  'Looking for a more peaceful dog outing? This private space is ready for your next visit.',
];
const supportedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
// Source photos may be large straight from a phone. They are resized and
// recompressed before upload, so only reject files that are unreasonable to
// process on-device.
const maxSourceImageBytes = 25 * 1024 * 1024;
const promotionCooldownMs = 7 * 24 * 60 * 60 * 1000;

export default function LocalPromotionsScreen() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ propertyId?: string }>();
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [promotions, setPromotions] = useState<LocalPromotion[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [message, setMessage] = useState(samples[0]);
  const [selectedImage, setSelectedImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isStartingCheckout, setIsStartingCheckout] = useState<string | null>(null);
  const [isSyncingSiteAddress, setIsSyncingSiteAddress] = useState(false);
  const [siteAddressReady, setSiteAddressReady] = useState(false);
  const [currentOpportunityCount, setCurrentOpportunityCount] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const selectedProperty = useMemo(
    () => properties.find((property) => property.id === selectedPropertyId) ?? null,
    [properties, selectedPropertyId]
  );

  // Promotion Center is a host tool, but every audience, purchase, and result
  // belongs to one private space. Keep the selected site's history isolated so
  // a host never mistakes another site's performance for this site's campaign.
  const selectedSitePromotions = useMemo(
    () => promotions.filter((promotion) => promotion.property_id === selectedPropertyId),
    [promotions, selectedPropertyId]
  );

  const promotionCooldown = useMemo(() => {
    if (!selectedPropertyId) return null;
    const currentPromotion = promotions.find((promotion) => {
      if (promotion.property_id !== selectedPropertyId) return false;
      if (!['draft', 'pending_payment', 'active'].includes(promotion.status)) return false;
      const nextAvailableAt = new Date(promotion.created_at).getTime() + promotionCooldownMs;
      return Number.isFinite(nextAvailableAt) && nextAvailableAt > Date.now();
    });
    if (!currentPromotion) return null;
    const nextAvailableAt = new Date(new Date(currentPromotion.created_at).getTime() + promotionCooldownMs);
    const daysRemaining = Math.max(1, Math.ceil((nextAvailableAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
    return { promotion: currentPromotion, nextAvailableAt, daysRemaining };
  }, [promotions, selectedPropertyId]);

  const currentPromotion = useMemo(() => promotions.find((promotion) =>
    promotion.property_id === selectedPropertyId
    && promotion.status === 'active'
    && Boolean(promotion.ends_at)
    && new Date(promotion.ends_at!).getTime() > Date.now()
  ) ?? null, [promotions, selectedPropertyId]);

  // Promotion History is a performance report. Keep payment attempts in local
  // state for checkout and cooldown handling, but never show unsent records
  // alongside results that hosts use to judge campaign performance.
  const performancePromotions = useMemo(
    () => selectedSitePromotions.filter((promotion) => ['active', 'expired'].includes(promotion.status)),
    [selectedSitePromotions]
  );

  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const [propertyResult, promotionResult, notificationResult] = await Promise.all([
      supabase.from('properties').select('id, name, site_address, city, state, postal_code').eq('host_id', session.user.id).eq('is_published', true).order('created_at', { ascending: false }),
      supabase.from('local_promotions').select('id, property_id, message, status, amount_cents, image_path, eligible_member_count, delivered_count, viewed_count, property_open_count, created_at, ends_at, moderation_status').order('created_at', { ascending: false }),
      supabase.from('host_promotion_notifications').select('id, title, body').is('read_at', null).order('created_at', { ascending: true }),
    ]);
    if (propertyResult.error) throw propertyResult.error;
    if (promotionResult.error) throw promotionResult.error;
    if (notificationResult.error) throw notificationResult.error;

    const loadedProperties = (propertyResult.data ?? []) as PropertyOption[];
    const promotionRows = (promotionResult.data ?? []) as LocalPromotion[];
    const imagePaths = promotionRows.map((promotion) => promotion.image_path).filter((path): path is string => Boolean(path));
    const { data: signedUrls } = imagePaths.length
      ? await supabase.storage.from('promotion-images').createSignedUrls(imagePaths, 60 * 60)
      : { data: [] as { path: string; signedUrl: string }[] };
    const urlsByPath = new Map((signedUrls ?? []).flatMap((file) => file.path && file.signedUrl ? [[file.path, file.signedUrl]] : []));

    setProperties(loadedProperties);
    setPromotions(promotionRows.map((promotion) => ({ ...promotion, image_url: promotion.image_path ? urlsByPath.get(promotion.image_path) ?? null : null })));
    setSelectedPropertyId((current) => current ?? (typeof params.propertyId === 'string' && loadedProperties.some((property) => property.id === params.propertyId) ? params.propertyId : loadedProperties[0]?.id ?? null));
    const newestNotification = (notificationResult.data ?? [])[0] as HostPromotionNotification | undefined;
    if (newestNotification) {
      Alert.alert(newestNotification.title, newestNotification.body);
      void supabase.from('host_promotion_notifications').update({ read_at: new Date().toISOString() }).eq('id', newestNotification.id);
    }
  }, [params.propertyId, session?.user.id]);

  useEffect(() => {
    void (async () => {
      try { setIsLoading(true); await load(); }
      catch (error) { setNotice({ tone: 'error', message: error instanceof Error ? error.message : 'We could not load promotions. Please refresh the page.' }); }
      finally { setIsLoading(false); }
    })();
  }, [load]);

  useEffect(() => {
    if (!selectedPropertyId) {
      setSiteAddressReady(false);
      return;
    }
    let active = true;
    void (async () => {
      setIsSyncingSiteAddress(true);
      const { data, error } = await supabase.functions.invoke('sync-site-promotion-location', {
        body: { propertyId: selectedPropertyId },
      });
      if (!active) return;
      setSiteAddressReady(!error && Boolean(data?.verified));
      if (error || data?.error) setNotice({ tone: 'error', message: data?.error ?? 'We could not use this saved site address. Review it in Property Details, then save again.' });
      setIsSyncingSiteAddress(false);
    })();
    return () => { active = false; };
  }, [selectedPropertyId]);

  useEffect(() => {
    let active = true;
    if (!selectedPropertyId || currentPromotion) {
      setCurrentOpportunityCount(null);
      return () => { active = false; };
    }
    void (async () => {
      setCurrentOpportunityCount(null);
      // Catch up pre-existing completed profiles automatically. New profiles
      // are already geocoded when saved; this only fills in older records and
      // returns no member address or coordinates to the host.
      const { error: backfillError } = await supabase.functions.invoke('backfill-member-promotion-locations', { body: {} });
      if (backfillError) console.warn('Promotion audience address backfill was not available', backfillError.message);
      const { data, error } = await supabase.rpc('get_site_promotion_opportunity', { p_property_id: selectedPropertyId });
      if (!active) return;
      if (error) {
        setNotice({ tone: 'error', message: 'We could not calculate your current new-guest opportunity. Please refresh.' });
        return;
      }
      setCurrentOpportunityCount(typeof data === 'number' ? data : 0);
    })();
    return () => { active = false; };
  }, [currentPromotion, selectedPropertyId]);

  const choosePromotionImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo permission needed', 'Allow photo access to attach a picture of your private space.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.mimeType && !supportedMimeTypes.includes(asset.mimeType)) {
      Alert.alert('Choose a photo', 'Please select a JPG, PNG, or WebP image.');
      return;
    }
    if (typeof asset.fileSize === 'number' && asset.fileSize > maxSourceImageBytes) {
      Alert.alert('Photo is too large', 'Choose an image smaller than 25 MB. ROVAH will optimize it before upload.');
      return;
    }
    setSelectedImage(asset);
  };

  const uploadPromotionImage = async (asset: ImagePicker.ImagePickerAsset) => {
    if (!session?.user.id) throw new Error('Please sign in again before uploading a photo.');
    let upload: { arrayBuffer: ArrayBuffer; contentType: string; extension: string };
    try {
      upload = await prepareImageUpload(asset, { maxDimension: 1600, compress: 0.8 });
    } catch {
      // Some embedded mobile browsers cannot use the canvas-based manipulator.
      // Preserve the ability to post a promotion when their original image fits
      // the existing 5 MB Storage limit.
      const response = await fetch(asset.uri);
      if (!response.ok) throw new Error('ROVAH could not read that photo. Please choose it again.');
      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength > 5 * 1024 * 1024) {
        throw new Error('This browser could not optimize that photo. Please choose a photo smaller than 5 MB or use your phone browser instead of Facebook.');
      }
      const contentType = supportedMimeTypes.includes(asset.mimeType ?? '') ? asset.mimeType! : 'image/jpeg';
      upload = {
        arrayBuffer,
        contentType,
        extension: contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg',
      };
    }
    const path = `${session.user.id}/promotion-${Date.now()}-${Math.random().toString(36).slice(2)}.${upload.extension}`;
    const { error } = await supabase.storage.from('promotion-images').upload(path, upload.arrayBuffer, { contentType: upload.contentType, upsert: false });
    if (error) throw error;
    return path;
  };

  const createDraft = async (): Promise<LocalPromotion | null> => {
    if (!selectedPropertyId || isSaving) return null;
    let uploadedImagePath: string | null = null;
    try {
      setNotice(null);
      setIsSaving(true);
      if (selectedImage) uploadedImagePath = await uploadPromotionImage(selectedImage);
      const { data, error } = await supabase.rpc('create_site_promotion_draft', {
        p_property_id: selectedPropertyId,
        p_message: message.trim(),
        p_image_path: uploadedImagePath,
      });
      if (error) throw error;
      const promotion = data as LocalPromotion;
      setSelectedImage(null);
      setNotice({
        tone: 'success',
        message: promotion.eligible_member_count > 0
          ? `${promotion.eligible_member_count} eligible local dog owner${promotion.eligible_member_count === 1 ? '' : 's'} can receive this promotion. Secure checkout is opening now; your message is sent only after payment is confirmed.`
          : 'Your promotion is ready, but no eligible local dog owners are available yet. It remains private and you will not be charged.',
      });
      await load();
      return promotion;
    } catch (error) {
      if (uploadedImagePath) await supabase.storage.from('promotion-images').remove([uploadedImagePath]);
      const message = errorMessage(error, 'We could not prepare this promotion. Please review the message and try again.');
      setNotice({ tone: 'error', message });
      Alert.alert('Promotion not started', message);
    } finally { setIsSaving(false); }
    return null;
  };

  const startCheckout = async (promotionId: string) => {
    if (isStartingCheckout) return;
    try {
      setNotice(null);
      setIsStartingCheckout(promotionId);
      const { data, error } = await supabase.functions.invoke('start-site-promotion-checkout', { body: { promotionId } });
      if (error) {
        const response = 'context' in error && error.context instanceof Response ? error.context : null;
        const failure = response ? await response.json().catch(() => null) as { error?: string } | null : null;
        throw new Error(failure?.error ?? error.message);
      }
      if (!data?.checkoutUrl) throw new Error(data?.error ?? 'Secure promotion checkout is not available.');
      setNotice({ tone: 'success', message: 'Secure payment is opening. The message is sent only after Stripe confirms the $2 payment.' });
      await Linking.openURL(data.checkoutUrl);
      await load();
    } catch (error) {
      const message = errorMessage(error, 'Secure promotion checkout is not configured. Your draft remains private.');
      setNotice({ tone: 'error', message });
      Alert.alert('Payment did not open', message);
    } finally { setIsStartingCheckout(null); }
  };

  const buyPromotion = async () => {
    if (!selectedPropertyId || isSaving || isStartingCheckout) return;
    if (!siteAddressReady) {
      setNotice({ tone: 'error', message: 'This saved site address must be confirmed before ROVAH can calculate the 50-mile audience.' });
      return;
    }
    const pendingPayment = promotionCooldown?.promotion.status === 'pending_payment' ? promotionCooldown.promotion : null;
    if (pendingPayment) {
      await startCheckout(pendingPayment.id);
      return;
    }
    if (promotionCooldown) {
      setNotice({ tone: 'error', message: `This site can run one promotion every 7 days. Your next promotion is available ${promotionCooldown.nextAvailableAt.toLocaleDateString()}.` });
      return;
    }
    const existingDraft = promotions.find((promotion) => promotion.property_id === selectedPropertyId && promotion.status === 'draft');
    if (existingDraft) {
      await startCheckout(existingDraft.id);
      return;
    }
    const promotion = await createDraft();
    if (promotion?.eligible_member_count && promotion.eligible_member_count > 0) {
      await startCheckout(promotion.id);
    }
  };

  return <SafeAreaView style={styles.safeArea}><ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <Pressable accessibilityRole="button" onPress={() => router.replace('/host-dashboard')} style={styles.backButton}><Text style={styles.backText}>Host Dashboard</Text></Pressable>
    <Text style={styles.eyebrow}>GROW YOUR SITE</Text>
    <Text style={styles.title}>Connect with dog owners who have not visited your site</Text>
    <Text style={styles.description}>For just $2, send your site’s message directly to new local customers through their ROVAH messenger. Your promotion reaches registered dog owners with verified saved locations within 50 miles who have not visited your site, helping you introduce your private space to fresh local members without bothering existing guests.</Text>
    <View style={styles.setupCard}>
      <Text style={styles.setupLabel}>SITE PROMOTION</Text>
      <Text style={styles.setupTitle}>$2.00</Text>
      <Text style={styles.setupText}>First review your audience count and message. A promotion is activated only after Stripe confirms payment.</Text>
    </View>
    <View style={styles.benefitCard}>
      <Text style={styles.benefitTitle}>Private, local, and site-specific</Text>
      <Text style={styles.benefitText}>Following a site or completing a confirmed reservation creates a connection, so that member is no longer counted as a new promotion opportunity.</Text>
      <Text style={styles.benefitText}>• Registered dog-owner accounts with a verified saved location within 50 miles are eligible.</Text>
      <Text style={styles.benefitText}>• Past visitors and currently booked guests at this site are excluded.</Text>
      <Text style={styles.benefitText}>• You see an audience count and results—not member names, contact details, or locations.</Text>
      <Text style={styles.benefitText}>• Your optional image and message appear in the eligible member’s in-app discovery experience.</Text>
    </View>
    {notice ? <View accessibilityRole="alert" style={[styles.notice, notice.tone === 'error' ? styles.noticeError : styles.noticeSuccess]}><Text style={[styles.noticeText, notice.tone === 'error' ? styles.noticeErrorText : styles.noticeSuccessText]}>{notice.message}</Text></View> : null}

    {isLoading ? <View style={styles.loading}><ActivityIndicator color={colors.forest} /></View> : properties.length === 0 ? <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Publish a private space first</Text><Text style={styles.emptyText}>Promotions are available for approved, published properties only.</Text></View> : <>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>1. Select a site</Text>
        <Text style={styles.sectionDescription}>Each site has its own promotion, audience, and performance results.</Text>
        <View style={styles.siteSwitcher}>{properties.map((property, index) => <Pressable key={property.id} accessibilityRole="button" accessibilityState={{ selected: selectedPropertyId === property.id }} onPress={() => setSelectedPropertyId(property.id)} style={[styles.siteSwitchButton, selectedPropertyId === property.id && styles.siteSwitchButtonSelected]}><Text style={[styles.siteSwitchText, selectedPropertyId === property.id && styles.siteSwitchTextSelected]}>Site {index + 1}</Text></Pressable>)}</View>
        {selectedProperty ? <View style={styles.selectedSiteCard}><Text style={styles.selectedSiteName}>{selectedProperty.name}</Text><Text style={styles.selectedSiteLocation}>{selectedProperty.site_address}, {selectedProperty.city}, {selectedProperty.state} {selectedProperty.postal_code}</Text></View> : null}
        {selectedProperty ? <View style={[styles.locationCard, siteAddressReady && styles.locationCardVerified]}><Text style={styles.locationTitle}>Promotion audience location</Text><Text style={styles.locationText}>{isSyncingSiteAddress ? 'Checking the saved site address for this promotion.' : siteAddressReady ? `Audience: eligible members within 50 miles of ${selectedProperty.name}, ${selectedProperty.city}, ${selectedProperty.state}.` : 'Your saved site address needs attention before ROVAH can calculate this 50-mile audience. Update it in Property Details and save your changes.'}</Text></View> : null}
      </View>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>2. Write your in-app message</Text>
        <Text style={styles.sectionDescription}>Use a sample or make it your own. Preview it first. When you are ready, choose Buy It — $2 to open secure checkout and send it to eligible local members.</Text>
        <View style={styles.sampleRow}>{samples.map((sample, index) => <Pressable key={sample} onPress={() => setMessage(sample)} style={[styles.sampleButton, message === sample && styles.sampleButtonSelected]}><Text style={[styles.sampleText, message === sample && styles.sampleTextSelected]}>Sample {index + 1}</Text></Pressable>)}</View>
        <TextInput accessibilityLabel="Promotion message" multiline maxLength={280} onChangeText={setMessage} placeholder="Tell nearby dog owners why your space is worth a visit." placeholderTextColor="#8A857A" style={styles.messageInput} value={message} />
        <Text style={styles.characterCount}>{message.trim().length}/280</Text>
        <View style={styles.photoSection}><Text style={styles.photoLabel}>Add a site photo (optional)</Text><Text style={styles.photoHint}>Use a clear photo that helps this specific property stand out.</Text><Pressable accessibilityRole="button" onPress={() => void choosePromotionImage()} style={styles.photoButton}><Text style={styles.photoButtonText}>Choose Photo</Text></Pressable>{selectedImage ? <View style={styles.selectedPhoto}><Image contentFit="cover" source={{ uri: selectedImage.uri }} style={styles.selectedPhotoImage} /><View style={styles.selectedPhotoContent}><Text numberOfLines={1} style={styles.selectedPhotoTitle}>Photo ready for review</Text><Pressable onPress={() => setSelectedImage(null)}><Text style={styles.removePhotoText}>Remove photo</Text></Pressable></View></View> : null}</View>
        <Pressable accessibilityRole="button" onPress={() => setShowPreview((value) => !value)} style={styles.previewButton}><Text style={styles.previewButtonText}>{showPreview ? 'Hide Preview' : 'Preview Promotion'}</Text></Pressable>
        {showPreview ? <View style={styles.previewCard}><Text style={styles.previewEyebrow}>MEMBER DISCOVERY PREVIEW</Text>{selectedImage ? <Image contentFit="cover" source={{ uri: selectedImage.uri }} style={styles.previewImage} /> : null}<Text style={styles.previewTitle}>{selectedProperty?.name ?? 'Your private space'}</Text><Text style={styles.previewMessage}>{message.trim() || 'Your message will appear here.'}</Text><View style={styles.previewAction}><Text style={styles.previewActionText}>View Private Space</Text></View></View> : null}
      </View>
      <Pressable accessibilityRole="button" disabled={!selectedPropertyId || !message.trim() || !siteAddressReady || isSaving || Boolean(isStartingCheckout) || Boolean(promotionCooldown && promotionCooldown.promotion.status !== 'pending_payment')} onPress={() => void buyPromotion()} style={[styles.saveButton, styles.buyButton, (!selectedPropertyId || !message.trim() || !siteAddressReady || isSaving || Boolean(isStartingCheckout) || Boolean(promotionCooldown && promotionCooldown.promotion.status !== 'pending_payment')) && styles.disabledButton]}>{isSaving || isStartingCheckout ? <ActivityIndicator color={colors.warmWhite} /> : <Text style={styles.saveButtonText}>{promotionCooldown?.promotion.status === 'pending_payment' ? 'Resume $2 Payment' : promotionCooldown ? `Next promotion available in ${promotionCooldown.daysRemaining} day${promotionCooldown.daysRemaining === 1 ? '' : 's'}` : 'Buy It — $2'}</Text>}</Pressable>
      <Text style={styles.saveNote}>{promotionCooldown?.promotion.status === 'pending_payment' ? 'Your site has a $2 payment waiting in Stripe. Resume checkout to send the message; no member message has been sent yet.' : promotionCooldown ? `One site promotion is available every 7 days. Your next promotion opens ${promotionCooldown.nextAvailableAt.toLocaleDateString()}.` : siteAddressReady ? 'No money is charged unless eligible local members are available. Results for sent promotions appear below.' : 'ROVAH uses the saved property address—not your phone location—to calculate the 50-mile audience.'}</Text>
    </>}
    <View style={styles.currentResultsCard}>
      <Text style={styles.currentResultsEyebrow}>{currentPromotion ? 'CURRENT PROMOTION RESULTS' : 'YOUR 50-MILE NEW GUEST OPPORTUNITY'}</Text>
      {currentPromotion ? <>
        <Text style={styles.currentResultsTitle}>{selectedProperty ? `${selectedProperty.name} is reaching new local guests` : 'Your promotion is reaching new local guests'}</Text>
        <View style={styles.resultsRow}><Result label="New guests" value={currentPromotion.eligible_member_count} /><Result label="Delivered" value={currentPromotion.delivered_count} /><Result label="Views" value={currentPromotion.viewed_count} /><Result label="Opens" value={currentPromotion.property_open_count} /></View>
        <Text style={styles.currentResultsText}>Results continue until {new Date(currentPromotion.ends_at!).toLocaleString()}.</Text>
      </> : <>
        <Text style={styles.currentResultsTitle}>{currentOpportunityCount === null ? 'Calculating your opportunity…' : `${currentOpportunityCount} new local guest${currentOpportunityCount === 1 ? '' : 's'} available to reach`}</Text>
        <Text style={styles.currentResultsText}>This count includes eligible members within 50 miles who have not followed this site or made a confirmed reservation here.</Text>
      </>}
    </View>
    <Text style={styles.historyHeading}>{selectedProperty ? `${selectedProperty.name} Promotion Performance` : 'Promotion Performance'}</Text>
    {performancePromotions.length === 0 ? <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No sent promotions for this site yet</Text><Text style={styles.emptyText}>After this site reaches local members, its delivery and engagement results will appear here.</Text></View> : performancePromotions.map((promotion) => <PromotionHistoryCard key={promotion.id} promotion={promotion} />)}
    <HostPageGuide title="How to use Promotion Center" intro="Use this page to send one short message to new local dog owners near your site." steps={[{ title: 'Choose the site', text: 'Tap the site you want to promote. The green box tells you how many new local guests are within 50 miles.' }, { title: 'Write and check your message', text: 'Pick a sample or write your own message. Add a photo if you want. Tap Preview Promotion before paying.' }, { title: 'Pay and send', text: 'Tap Buy It — $2. After Stripe confirms payment, ROVAH sends the promotion. You are not charged when there are no eligible guests.' }, { title: 'Read your results', text: 'New guests is the starting audience. Delivered shows messages sent. Views and Opens show what guests did during the seven-day promotion.' }]} />
  </ScrollView></SafeAreaView>;
}

function Result({ label, value }: { label: string; value: number }) { return <View style={styles.result}><Text style={styles.resultValue}>{value}</Text><Text style={styles.resultLabel}>{label}</Text></View>; }

function PromotionHistoryCard({ promotion }: { promotion: LocalPromotion }) {
  const hasAudience = promotion.eligible_member_count > 0;
  const statusLabel = promotion.status === 'pending_payment' ? 'Payment in progress' : promotion.status === 'active' ? 'Sent to local members' : promotion.status === 'draft' && !hasAudience ? 'No local audience yet' : promotion.status === 'draft' ? 'Private draft ready' : promotion.status.replace('_', ' ');
  const note = promotion.status === 'active'
    ? promotion.ends_at ? `Your message is active until ${new Date(promotion.ends_at).toLocaleString()}.` : 'Your message is active for the selected local audience.'
    : promotion.status === 'pending_payment'
      ? 'Finish secure Stripe checkout to send this promotion. No message is sent until Stripe confirms payment.'
      : promotion.status === 'draft' && !hasAudience
        ? 'There are currently no eligible dog-owner accounts with verified saved locations within 50 miles who have not visited this site. No message will be sent and no charge can be made.'
        : promotion.status === 'draft' && promotion.moderation_status === 'rejected'
          ? 'This draft needs a revised message before it can be sent. No charge was made.'
          : promotion.status === 'draft'
            ? 'This promotion is ready for secure checkout. Use the Buy It — $2 button above when you are ready to send it.'
            : promotion.status === 'cancelled'
              ? 'This draft was discarded. It was never sent and no charge was made.'
              : 'This promotion is not active. It was not delivered unless Stripe confirmed payment.';
  return <View style={styles.historyCard}>
    <View style={styles.historyHeader}><Text style={styles.historyStatus}>{statusLabel}</Text><Text style={styles.historyPrice}>$2.00</Text></View>
    {promotion.image_url ? <Image accessibilityLabel="Promotion spot photo" contentFit="cover" source={{ uri: promotion.image_url }} style={styles.historyImage} /> : null}
    <Text numberOfLines={3} style={styles.historyMessage}>{promotion.message}</Text>
    <View style={styles.resultsRow}><Result label="New guests" value={promotion.eligible_member_count} /><Result label="Delivered" value={promotion.delivered_count} /><Result label="Views" value={promotion.viewed_count} /><Result label="Opens" value={promotion.property_open_count} /></View>
    <Text style={styles.historyNote}>{note}</Text>
  </View>;
}

const styles = StyleSheet.create({
  currentResultsCard: { backgroundColor: colors.lightGreen, borderColor: '#9BB58E', borderRadius: 18, borderWidth: 1, marginTop: 22, padding: 16 },
  currentResultsEyebrow: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.05 },
  currentResultsTitle: { color: colors.forest, fontSize: 18, fontWeight: '900', lineHeight: 24, marginTop: 6 },
  currentResultsText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 12 },
  buyButton: { backgroundColor: colors.forest },
  locationCard: { backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 13, borderWidth: 1, marginTop: 12, padding: 13 },
  locationCardVerified: { backgroundColor: colors.lightGreen, borderColor: '#9BB58E' },
  locationTitle: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  locationText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  safeArea: { flex: 1, backgroundColor: colors.cream }, container: { padding: 20, paddingBottom: 42 }, backButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }, backText: { color: colors.forest, fontSize: 16, fontWeight: '800' }, eyebrow: { color: colors.brown, fontSize: 12, fontWeight: '900', letterSpacing: 1.2, marginTop: 8 }, title: { color: colors.forest, fontSize: 30, fontWeight: '900', marginTop: 5 }, description: { color: colors.muted, fontSize: 16, lineHeight: 23, marginTop: 10 }, setupCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, marginTop: 20, padding: 17 }, setupLabel: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 }, setupTitle: { color: colors.forest, fontSize: 19, fontWeight: '900', marginTop: 5 }, setupText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 6 }, benefitCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, marginTop: 12, padding: 16 }, benefitTitle: { color: colors.forest, fontSize: 17, fontWeight: '900' }, benefitText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 7 }, notice: { borderRadius: 14, borderWidth: 1, marginTop: 12, padding: 14 }, noticeSuccess: { backgroundColor: colors.lightGreen, borderColor: '#9BB58E' }, noticeError: { backgroundColor: '#FFF1EC', borderColor: '#C26A56' }, noticeText: { fontSize: 14, fontWeight: '700', lineHeight: 20 }, noticeSuccessText: { color: colors.forest }, noticeErrorText: { color: '#8A3328' }, loading: { paddingVertical: 48 }, card: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, marginTop: 18, padding: 16 }, sectionTitle: { color: colors.forest, fontSize: 18, fontWeight: '900' }, sectionDescription: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 5 }, siteSwitcher: { flexDirection: 'row', gap: 8, marginTop: 14 }, siteSwitchButton: { alignItems: 'center', backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 12, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 44 }, siteSwitchButtonSelected: { backgroundColor: colors.forest, borderColor: colors.forest }, siteSwitchText: { color: colors.forest, fontSize: 14, fontWeight: '900' }, siteSwitchTextSelected: { color: colors.warmWhite }, selectedSiteCard: { backgroundColor: colors.lightGreen, borderColor: colors.olive, borderRadius: 13, borderWidth: 1, marginTop: 10, padding: 13 }, selectedSiteName: { color: colors.forest, fontSize: 15, fontWeight: '900' }, selectedSiteLocation: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 3 }, sampleRow: { flexDirection: 'row', gap: 7, marginTop: 14 }, sampleButton: { borderColor: colors.border, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 }, sampleButtonSelected: { backgroundColor: colors.forest, borderColor: colors.forest }, sampleText: { color: colors.forest, fontSize: 12, fontWeight: '900' }, sampleTextSelected: { color: colors.warmWhite }, messageInput: { backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 13, borderWidth: 1, color: colors.forest, fontSize: 15, lineHeight: 21, marginTop: 14, minHeight: 122, padding: 13 }, characterCount: { color: colors.muted, fontSize: 12, marginTop: 6, textAlign: 'right' }, photoSection: { marginTop: 13 }, photoLabel: { color: colors.forest, fontSize: 15, fontWeight: '900' }, photoHint: { color: colors.muted, fontSize: 12, marginTop: 3 }, photoButton: { alignItems: 'center', borderColor: colors.forest, borderRadius: 12, borderWidth: 1, justifyContent: 'center', marginTop: 9, minHeight: 44 }, photoButtonText: { color: colors.forest, fontSize: 14, fontWeight: '900' }, selectedPhoto: { alignItems: 'center', backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', marginTop: 10, overflow: 'hidden' }, selectedPhotoImage: { height: 74, width: 96 }, selectedPhotoContent: { flex: 1, paddingHorizontal: 11, paddingVertical: 8 }, selectedPhotoTitle: { color: colors.forest, fontSize: 13, fontWeight: '900', lineHeight: 18 }, removePhotoText: { color: '#9B4E3B', fontSize: 13, fontWeight: '900', marginTop: 6 }, previewButton: { alignItems: 'center', borderColor: colors.forest, borderRadius: 12, borderWidth: 1, justifyContent: 'center', marginTop: 12, minHeight: 44 }, previewButtonText: { color: colors.forest, fontSize: 14, fontWeight: '900' }, previewCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 14, borderWidth: 1, marginTop: 14, padding: 14 }, previewEyebrow: { color: colors.brown, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }, previewImage: { borderRadius: 10, height: 160, marginTop: 11, width: '100%' }, previewTitle: { color: colors.forest, fontSize: 17, fontWeight: '900', marginTop: 8 }, previewMessage: { color: colors.forest, fontSize: 14, lineHeight: 20, marginTop: 7 }, previewAction: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 10, justifyContent: 'center', marginTop: 12, minHeight: 42 }, previewActionText: { color: colors.warmWhite, fontSize: 13, fontWeight: '900' }, saveButton: { alignItems: 'center', backgroundColor: colors.brown, borderRadius: 14, justifyContent: 'center', marginTop: 18, minHeight: 54 }, disabledButton: { opacity: 0.55 }, saveButtonText: { color: colors.warmWhite, fontSize: 16, fontWeight: '900' }, saveNote: { color: colors.muted, fontSize: 12, lineHeight: 18, marginHorizontal: 8, marginTop: 9, textAlign: 'center' }, historyHeading: { color: colors.forest, fontSize: 21, fontWeight: '900', marginBottom: 12, marginTop: 30 }, emptyCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, padding: 17 }, emptyTitle: { color: colors.forest, fontSize: 16, fontWeight: '900' }, emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 6 }, historyCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 16, borderWidth: 1, marginBottom: 11, padding: 15 }, historyHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }, historyStatus: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 0.8, textTransform: 'uppercase' }, historyPrice: { color: colors.forest, fontSize: 15, fontWeight: '900' }, historyImage: { borderRadius: 11, height: 138, marginTop: 11, width: '100%' }, historyMessage: { color: colors.forest, fontSize: 14, lineHeight: 20, marginTop: 8 }, resultsRow: { flexDirection: 'row', gap: 8, marginTop: 13 }, result: { backgroundColor: colors.cream, borderRadius: 10, flex: 1, paddingVertical: 8 }, resultValue: { color: colors.forest, fontSize: 17, fontWeight: '900', textAlign: 'center' }, resultLabel: { color: colors.muted, fontSize: 10, fontWeight: '800', marginTop: 2, textAlign: 'center' }, historyNote: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 11 }, checkoutButton: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 12, justifyContent: 'center', marginTop: 12, minHeight: 46 }, checkoutButtonText: { color: colors.warmWhite, fontSize: 14, fontWeight: '900' }, discardButton: { alignItems: 'center', borderColor: '#9B4E3B', borderRadius: 12, borderWidth: 1, justifyContent: 'center', marginTop: 8, minHeight: 42 }, discardButtonText: { color: '#9B4E3B', fontSize: 14, fontWeight: '900' },
});
