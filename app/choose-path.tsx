import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../constants/theme';
import { supabase } from '../lib/supabase';
import { useAuth } from '../services/auth-context';

type BenefitInfo = {
  key: 'private-spaces' | 'happier-dogs' | 'stronger-community' | 'extra-income';
  title: string;
  subtitle: string;
  paragraphs: string[];
  sections?: { title: string; items: string[] }[];
};

type DiscoveryData = {
  memberCount: number;
  newMembersLast30Days: number;
  cities: { city: string; state: string }[];
  reviewSummary: { count: number; averageRating: number };
  reviews: { rating: number; text: string }[];
  properties: {
    id: string;
    name: string;
    city: string;
    state: string;
    description: string | null;
    isFullyFenced: boolean;
    imageUrl: string | null;
    reviewCount: number;
    averageRating: number | null;
  }[];
};

const benefits: BenefitInfo[] = [
  {
    key: 'private-spaces',
    title: 'Private Spaces',
    subtitle: 'Find It. Book It. Unleash.',
    paragraphs: [
      'ROVAH connects dog owners with private dog parks, fenced dog runs, and other secure off-leash spaces where dogs can safely run, explore, sniff, train, and play without the stress of crowded public parks. Find your place to Unleash.',
      'Whether you are looking for a large fenced dog park, private dog run, open acreage, wooded trails, or a quiet place for training, every property offers a unique experience.',
      'Every listing includes photos, property details, amenities, availability, pricing, and host information so you know exactly what to expect before you arrive.',
      'ROVAH makes finding safe outdoor space simple—giving dogs the freedom they deserve while giving owners peace of mind.',
    ],
    sections: [
      { title: 'Private spaces are especially valuable for', items: ['Reactive or anxious dogs', 'Puppies learning confidence', 'Senior dogs needing peaceful exercise', 'Dogs recovering from injury', 'Families wanting a private outing', 'Owners who simply enjoy having space to themselves'] },
      { title: 'Amenities may include', items: ['Fully fenced yards', 'Open fields', 'Walking trails', 'Water stations', 'Shade structures', 'Seating areas', 'Toys and agility equipment', 'Parking', 'Multiple play areas'] },
    ],
  },
  {
    key: 'happier-dogs',
    title: 'Happier Dogs',
    subtitle: 'Exercise, Enrichment, and Better Health',
    paragraphs: [
      'Dogs thrive when they have room to move, explore, and use their natural instincts.',
      'Regular off-leash exercise provides far more than physical activity—it improves overall health, confidence, and behavior.',
      'Every dog is different. Some enjoy chasing balls across open fields. Others simply enjoy quietly exploring new scents or relaxing beside their owner.',
      'ROVAH gives every dog the opportunity to enjoy outdoor experiences that match their personality and comfort level. A happier dog often means a happier owner.',
    ],
    sections: [{ title: 'Benefits often include', items: ['Reduced anxiety and stress', 'Better physical fitness', 'Mental stimulation through exploration', 'Improved obedience and focus', 'Healthier weight', 'Better social experiences', 'Reduced destructive behavior at home', 'Improved quality of life'] }],
  },
  {
    key: 'stronger-community',
    title: 'Stronger Community',
    subtitle: 'Connecting People Through Their Love of Dogs',
    paragraphs: [
      'ROVAH is more than a place to find and book private dog spaces. It is a growing community built around responsible dog ownership and shared Unleash experiences.',
      'Hosts can welcome visitors to their properties while creating new friendships with fellow dog lovers. Guests discover unique places, support local property owners, and enjoy experiences that are not available in traditional dog parks.',
      'ROVAH is designed to strengthen connections between people while creating more opportunities for dogs to enjoy safe outdoor adventures.',
      'Together, we are building a community centered on trust, respect, and a shared love for dogs.',
    ],
    sections: [{ title: 'As the community grows, members will be able to', items: ['Follow favorite hosts', 'Receive updates on new spaces', 'Share reviews and experiences', 'Return to favorite locations', 'Discover new properties nearby', 'Support local hosts and small property owners'] }],
  },
  {
    key: 'extra-income',
    title: 'Extra Income',
    subtitle: 'Turn Your Property Into Additional Income',
    paragraphs: [
      'If you have land that dogs would enjoy, ROVAH makes it easy to share your space and earn extra income on your schedule.',
      'You stay in complete control. ROVAH provides the technology to help manage reservations, payments, communication, and guest experiences so you can focus on your property.',
      'Many hosts use ROVAH to generate income from spaces that would otherwise sit unused.',
      'Whether you are looking to earn a little extra each month or maximize the value of your property, ROVAH provides an easy way to connect with dog owners looking for safe, private outdoor spaces.',
    ],
    sections: [
      { title: 'You decide', items: ['When your property is available', 'Your hourly price', 'Which amenities you offer', 'How many dogs are allowed', 'Your booking rules', 'Your availability calendar'] },
      { title: 'Great spaces include', items: ['Large fenced backyards', 'Rural properties', 'Open fields', 'Wooded acreage', 'Hobby farms', 'Private trails'] },
    ],
  },
];

export default function ChoosePathScreen() {
  const { isHost, isLoading, isMember, session } = useAuth();
  const [selectedBenefit, setSelectedBenefit] = useState<BenefitInfo | null>(null);
  const [discovery, setDiscovery] = useState<DiscoveryData | null>(null);
  const [selectedDiscoverySite, setSelectedDiscoverySite] = useState<DiscoveryData['properties'][number] | null>(null);
  useEffect(() => {
    if (isLoading || !session) return;
    if (isHost) {
      router.replace('/host-dashboard' as never);
      return;
    }
    if (isMember) router.replace('/dashboard' as never);
  }, [isHost, isLoading, isMember, session]);

  useEffect(() => {
    let isCurrent = true;

    const loadDiscovery = async () => {
      const { data, error } = await supabase.functions.invoke<DiscoveryData>('get-public-discovery');
      if (!isCurrent || error || !data) return;
      setDiscovery(data);
    };

    void loadDiscovery();
    return () => { isCurrent = false; };
  }, []);

  const openMemberPath = () => {
    if (isLoading) return;
    if (session && isMember) {
      router.replace('/dashboard' as never);
      return;
    }

    router.replace('/sign-in?intent=member' as never);
  };

  const openHostPath = () => {
    router.replace(isHost ? '/host-dashboard' : '/sign-in?intent=host');
  };
  const benefitHotspotStyles = [
    styles.benefitHotspot1,
    styles.benefitHotspot2,
    styles.benefitHotspot3,
    styles.benefitHotspot4,
  ];

  return (
    <>
      <Head>
        <title>Private Fenced Dog Parks & Dog Runs in Northville, MI | ROVAH</title>
        <meta name="description" content="Reserve a private fenced dog park, secure dog run, or off-leash dog play space in Northville, Michigan. Explore ROVAH locations and guest reviews." />
        <link rel="canonical" href="https://rovah.dog/choose-path" />
        <meta property="og:title" content="Private Fenced Dog Parks & Dog Runs in Northville, MI | ROVAH" />
        <meta property="og:description" content="Explore private fenced dog parks, secure dog runs, and off-leash play spaces where you and your dog can Unleash." />
        <meta property="og:url" content="https://rovah.dog/choose-path" />
      </Head>
      <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.artworkContainer}>
          <Image
            accessibilityLabel="ROVAH member and host options"
            contentFit="contain"
            source={require('../assets/images/rovah-path-picker.png')}
            style={styles.artwork}
          />

          <Pressable
            accessibilityHint="Opens space search or member sign in"
            accessibilityLabel="Find your place to Unleash"
            accessibilityRole="button"
            onPress={openMemberPath}
            style={({ pressed }) => [styles.findSpaceButton, pressed && styles.buttonPressed]}
          />

          <Pressable
            accessibilityHint="Opens the host dashboard or host sign in"
            accessibilityLabel="Manage My Property"
            accessibilityRole="button"
            onPress={openHostPath}
            style={({ pressed }) => [styles.managePropertyButton, pressed && styles.buttonPressed]}
          />

          <View pointerEvents="none" style={styles.artworkFadeBlend} />
        </View>

        <View pointerEvents="none" style={styles.discoveryTransition} />

        <View style={styles.discoverySection}>
          <Text style={styles.discoveryEyebrow}>DISCOVER ROVAH</Text>
          <Text style={styles.discoveryTitle}>Private places. Real guest experiences.</Text>
          <Text style={styles.discoveryIntro}>
            Explore the spaces and feedback that are helping dogs Unleash more freedom.
          </Text>

          {discovery ? <>
            <View style={styles.discoveryStats}>
              <View style={styles.discoveryStat}>
                <Text style={styles.discoveryStatValue}>{discovery.memberCount}</Text>
                <Text style={styles.discoveryStatLabel}>ROVAH MEMBERS</Text>
                <Text style={styles.discoveryGrowthText}>{discovery.newMembersLast30Days} new in the past 30 days</Text>
              </View>
              <View style={styles.discoveryStatDivider} />
              <View style={styles.discoveryStat}>
                <Text style={styles.discoveryStatValue}>★ {discovery.reviewSummary.averageRating.toFixed(1)}</Text>
              </View>
            </View>

            {discovery.cities.length ? <View style={styles.cityCard}>
              <Text style={styles.cityLabel}>ACTIVE MEMBERS FROM</Text>
              <Text style={styles.cityText}>{discovery.cities.map((city) => city.city).join(' • ')}</Text>
            </View> : null}

            {discovery.reviews.length ? <>
              <Text style={styles.discoverySectionLabel}>WHAT GUESTS ARE SAYING</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reviewRow}>
                {discovery.reviews.map((review, index) => <View key={`${review.text}-${index}`} style={styles.reviewCard}>
                  <Text style={styles.reviewRating}>★ {review.rating.toFixed(1)}</Text>
                  <Text numberOfLines={5} style={styles.reviewText}>“{review.text}”</Text>
                </View>)}
              </ScrollView>
            </> : null}

            {discovery.properties.length ? <>
              <Text style={styles.discoverySectionLabel}>CURRENT ROVAH SPACES</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.siteRow}>
                {discovery.properties.map((property) => <Pressable
                  accessibilityHint="Opens this site’s public details and full photo"
                  accessibilityLabel={`View ${property.name}`}
                  accessibilityRole="button"
                  key={property.id}
                  onPress={() => setSelectedDiscoverySite(property)}
                  style={({ pressed }) => [styles.siteCard, pressed && styles.siteCardPressed]}
                >
                  {property.imageUrl ? <Image contentFit="cover" source={{ uri: property.imageUrl }} style={styles.siteImage} /> : <View style={styles.siteImageFallback}><Text style={styles.siteImageFallbackText}>ROVAH</Text></View>}
                  <View style={styles.siteCopy}>
                    <Text numberOfLines={1} style={styles.siteName}>{property.name}</Text>
                    <Text numberOfLines={1} style={styles.siteLocation}>{property.city}, {property.state}</Text>
                    <View style={styles.siteHighlights}>
                      {property.isFullyFenced ? <Text style={styles.sitePill}>Fully fenced</Text> : <Text style={styles.sitePill}>Private space</Text>}
                      {property.averageRating !== null ? <Text style={styles.siteRating}>★ {property.averageRating.toFixed(1)} ({property.reviewCount})</Text> : null}
                    </View>
                  </View>
                </Pressable>)}
              </ScrollView>
            </> : null}
          </> : <View style={styles.discoveryLoading}><ActivityIndicator color={colors.forest} /><Text style={styles.discoveryLoadingText}>Loading current ROVAH activity…</Text></View>}

          <View style={styles.growthCard}>
            <Text style={styles.growthEyebrow}>EXPANDING THE ROVAH MAP</Text>
            <Text style={styles.growthTitle}>More private spaces are coming.</Text>
            <Text style={styles.growthText}>We’re mapping new communities and connecting with qualified hosts.</Text>
          </View>

          <Pressable
            accessibilityLabel="Join ROVAH Free as a dog owner"
            accessibilityRole="button"
            onPress={() => router.push('/sign-up?intent=guest' as never)}
            style={({ pressed }) => [styles.joinButton, pressed && styles.buttonPressed]}
          >
            <Text style={styles.joinButtonText}>Join ROVAH Free</Text>
          </Pressable>
        </View>

        <View style={styles.benefitsSection}>
          <Image
            accessibilityLabel="ROVAH benefits for dogs, members, hosts, and the community"
            contentFit="contain"
            source={require('../assets/images/rovah-path-picker-benefits.png')}
            style={styles.benefitsArtwork}
          />
          {benefits.map((benefit, index) => (
            <Pressable
              accessibilityHint={`Opens more information about ${benefit.title}`}
              accessibilityLabel={`Learn about ${benefit.title}`}
              accessibilityRole="button"
              key={benefit.key}
              onPress={() => setSelectedBenefit(benefit)}
              style={({ pressed }) => [styles.benefitHotspot, benefitHotspotStyles[index], pressed && styles.buttonPressed]}
            />
          ))}
        </View>

        <View pointerEvents="none" style={styles.artworkDivider} />

        <View style={styles.informationSection}>
          <Pressable accessibilityRole="link" onPress={() => router.push('/legal' as never)} style={styles.informationLink}>
            <Text style={styles.informationLinkTitle}>Legal Library</Text>
            <Text style={styles.informationLinkText}>Terms, privacy, safety, pricing, and marketplace policies</Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => router.push('/admin-sign-in' as never)} style={styles.administratorLink}>
            <Text style={styles.administratorLinkText}>Administrator sign in</Text>
          </Pressable>
        </View>

      </ScrollView>

      <Modal
        animationType="fade"
        onRequestClose={() => setSelectedBenefit(null)}
        transparent
        visible={Boolean(selectedBenefit)}
      >
        <View style={styles.benefitModalBackdrop}>
          <View style={styles.benefitModalCard}>
            {selectedBenefit ? <>
              <View style={styles.benefitModalHeading}>
                <View style={styles.benefitModalHeadingCopy}>
                  <Text style={styles.benefitModalTitle}>{selectedBenefit.title}</Text>
                  <Text style={styles.benefitModalSubtitle}>{selectedBenefit.subtitle}</Text>
                </View>
                <Pressable accessibilityLabel="Close information" accessibilityRole="button" onPress={() => setSelectedBenefit(null)} style={styles.benefitModalClose}>
                  <Text style={styles.benefitModalCloseText}>×</Text>
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.benefitModalContent} showsVerticalScrollIndicator>
                {selectedBenefit.paragraphs.slice(0, 2).map((paragraph) => <Text key={paragraph} style={styles.benefitModalParagraph}>{paragraph}</Text>)}
                {selectedBenefit.sections?.map((section) => <View key={section.title} style={styles.benefitModalSection}>
                  <Text style={styles.benefitModalSectionTitle}>{section.title}</Text>
                  {section.items.map((item) => <View key={item} style={styles.benefitModalBulletRow}><Text style={styles.benefitModalBullet}>•</Text><Text style={styles.benefitModalBulletText}>{item}</Text></View>)}
                </View>)}
                {selectedBenefit.paragraphs.slice(2).map((paragraph) => <Text key={paragraph} style={styles.benefitModalParagraph}>{paragraph}</Text>)}
                <Pressable accessibilityRole="button" onPress={() => setSelectedBenefit(null)} style={styles.benefitModalDone}><Text style={styles.benefitModalDoneText}>Close</Text></Pressable>
              </ScrollView>
            </> : null}
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => setSelectedDiscoverySite(null)}
        transparent
        visible={Boolean(selectedDiscoverySite)}
      >
        <View style={styles.siteModalBackdrop}>
          <View style={styles.siteModalCard}>
            <Pressable accessibilityLabel="Close site details" accessibilityRole="button" onPress={() => setSelectedDiscoverySite(null)} style={styles.siteModalClose}>
              <Text style={styles.siteModalCloseText}>×</Text>
            </Pressable>
            {selectedDiscoverySite?.imageUrl ? <Image contentFit="contain" source={{ uri: selectedDiscoverySite.imageUrl }} style={styles.siteModalImage} /> : <View style={styles.siteModalImageFallback}><Text style={styles.siteModalImageFallbackText}>ROVAH</Text></View>}
            {selectedDiscoverySite ? <View style={styles.siteModalCopy}>
              <Text style={styles.siteModalName}>{selectedDiscoverySite.name}</Text>
              <Text style={styles.siteModalLocation}>{selectedDiscoverySite.city}, {selectedDiscoverySite.state}</Text>
              <Text style={styles.siteModalDescription}>{selectedDiscoverySite.description || 'A private ROVAH space for dogs to run, play, and explore.'}</Text>
              <View style={styles.siteModalHighlights}>
                <Text style={styles.siteModalPill}>{selectedDiscoverySite.isFullyFenced ? 'Fully fenced' : 'Private space'}</Text>
                {selectedDiscoverySite.averageRating !== null ? <Text style={styles.siteModalRating}>★ {selectedDiscoverySite.averageRating.toFixed(1)} ({selectedDiscoverySite.reviewCount} reviews)</Text> : null}
              </View>
            </View> : null}
          </View>
        </View>
      </Modal>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#F1E1C8',
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  artworkContainer: {
    aspectRatio: 4 / 5,
    position: 'relative',
    width: '100%',
  },
  artwork: {
    height: '100%',
    width: '100%',
  },
  benefitsSection: {
    backgroundColor: '#F1E1C8',
    position: 'relative',
    width: '100%',
  },
  benefitsArtwork: {
    aspectRatio: 943 / 528,
    width: '100%',
  },
  benefitHotspot: { bottom: '27%', position: 'absolute', top: '22%', zIndex: 1 },
  benefitHotspot1: { left: '1%', right: '76%' },
  benefitHotspot2: { left: '26%', right: '51%' },
  benefitHotspot3: { left: '51%', right: '26%' },
  benefitHotspot4: { left: '76%', right: '1%' },
  artworkDivider: { backgroundColor: '#704821', height: 4, width: '100%' },
  informationSection: { paddingBottom: 26, paddingHorizontal: 24, paddingTop: 12 },
  informationLink: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  informationLinkTitle: { color: colors.forest, fontSize: 15, fontWeight: '900', textDecorationLine: 'underline' },
  informationLinkText: { color: colors.muted, fontSize: 12, marginTop: 4, textAlign: 'center' },
  administratorLink: { alignItems: 'center', paddingBottom: 4, paddingTop: 10 },
  administratorLinkText: { color: colors.muted, fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
  findSpaceButton: {
    bottom: '21.4%',
    left: '16%',
    position: 'absolute',
    right: '16%',
    top: '71%',
    zIndex: 1,
  },
  managePropertyButton: {
    bottom: '4.2%',
    left: '57%',
    position: 'absolute',
    right: '9%',
    top: '86.5%',
    zIndex: 1,
  },
  artworkFadeBlend: {
    backgroundColor: '#F1E1C8',
    bottom: 0,
    height: 6,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  discoveryTransition: { backgroundColor: colors.forest, height: 8, marginTop: 20, width: '100%' },
  discoverySection: { backgroundColor: colors.cream, paddingBottom: 28, paddingHorizontal: 20, paddingTop: 23 },
  discoveryEyebrow: { color: colors.brown, fontSize: 12, fontWeight: '900', letterSpacing: 1.4, textAlign: 'center' },
  discoveryTitle: { color: colors.forest, fontSize: 28, fontWeight: '900', lineHeight: 34, marginTop: 7, textAlign: 'center' },
  discoveryIntro: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 9, textAlign: 'center' },
  discoveryStats: { alignItems: 'stretch', backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, flexDirection: 'row', marginTop: 21, paddingVertical: 16 },
  discoveryStat: { alignItems: 'center', flex: 1, justifyContent: 'center', paddingHorizontal: 8 },
  discoveryStatValue: { color: colors.forest, fontSize: 22, fontWeight: '900' },
  discoveryStatLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', lineHeight: 16, marginTop: 3, textAlign: 'center' },
  discoveryGrowthText: { color: colors.brown, fontSize: 10, fontWeight: '900', lineHeight: 15, marginTop: 4, textAlign: 'center', textTransform: 'uppercase' },
  discoveryStatDivider: { backgroundColor: colors.border, width: 1 },
  cityCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 16, borderWidth: 1, marginTop: 12, padding: 14 },
  cityLabel: { color: colors.brown, fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  cityText: { color: colors.forest, fontSize: 14, fontWeight: '800', lineHeight: 21, marginTop: 5 },
  discoverySectionLabel: { color: colors.forest, fontSize: 13, fontWeight: '900', letterSpacing: 1, marginTop: 25 },
  reviewRow: { gap: 12, paddingRight: 20, paddingTop: 10 },
  reviewCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 16, borderWidth: 1, minHeight: 154, padding: 15, width: 250 },
  reviewRating: { color: colors.brown, fontSize: 15, fontWeight: '900' },
  reviewText: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8 },
  siteRow: { gap: 12, paddingRight: 20, paddingTop: 10 },
  siteCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 16, borderWidth: 1, overflow: 'hidden', width: 224 },
  siteCardPressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  siteImage: { height: 124, width: '100%' },
  siteImageFallback: { alignItems: 'center', backgroundColor: colors.lightGreen, height: 124, justifyContent: 'center', width: '100%' },
  siteImageFallbackText: { color: colors.forest, fontSize: 19, fontWeight: '900', letterSpacing: 1.3 },
  siteCopy: { padding: 13 },
  siteName: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  siteLocation: { color: colors.muted, fontSize: 13, marginTop: 3 },
  siteHighlights: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  sitePill: { backgroundColor: colors.lightGreen, borderRadius: 999, color: colors.olive, fontSize: 11, fontWeight: '900', overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 5 },
  siteRating: { color: colors.brown, fontSize: 12, fontWeight: '900' },
  discoveryLoading: { alignItems: 'center', backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 16, borderWidth: 1, marginTop: 20, minHeight: 82, justifyContent: 'center', padding: 14 },
  discoveryLoadingText: { color: colors.muted, fontSize: 13, marginTop: 8 },
  growthCard: { backgroundColor: colors.forest, borderColor: colors.gold, borderRadius: 18, borderWidth: 2, marginTop: 24, padding: 19 },
  growthEyebrow: { color: colors.gold, fontSize: 10, fontWeight: '900', letterSpacing: 1.25 },
  growthTitle: { color: colors.warmWhite, fontSize: 22, fontWeight: '900', lineHeight: 27, marginTop: 5 },
  growthText: { color: '#EAE7D8', fontSize: 14, lineHeight: 21, marginTop: 6 },
  joinButton: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 14, justifyContent: 'center', marginTop: 16, minHeight: 55 },
  joinButtonText: { color: colors.warmWhite, fontSize: 17, fontWeight: '900' },
  buttonPressed: {
    opacity: 0.62,
  },
  benefitModalBackdrop: { alignItems: 'center', backgroundColor: 'rgba(18, 34, 23, 0.62)', flex: 1, justifyContent: 'center', padding: 18 },
  benefitModalCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 24, borderWidth: 1, maxHeight: '86%', maxWidth: 520, overflow: 'hidden', width: '100%' },
  benefitModalHeading: { alignItems: 'flex-start', backgroundColor: colors.lightGreen, borderBottomColor: '#CBD1BD', borderBottomWidth: 1, flexDirection: 'row', paddingHorizontal: 20, paddingVertical: 18 },
  benefitModalHeadingCopy: { flex: 1, paddingRight: 8 },
  benefitModalTitle: { color: colors.forest, fontSize: 25, fontWeight: '900', lineHeight: 30 },
  benefitModalSubtitle: { color: colors.brown, fontSize: 14, fontWeight: '800', lineHeight: 20, marginTop: 5 },
  benefitModalClose: { alignItems: 'center', borderColor: colors.forest, borderRadius: 18, borderWidth: 1, height: 36, justifyContent: 'center', width: 36 },
  benefitModalCloseText: { color: colors.forest, fontSize: 27, fontWeight: '400', lineHeight: 30 },
  benefitModalContent: { padding: 20, paddingBottom: 26 },
  benefitModalParagraph: { color: colors.muted, fontSize: 15, lineHeight: 23, marginBottom: 15 },
  benefitModalSection: { backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 16, borderWidth: 1, marginBottom: 16, padding: 15 },
  benefitModalSectionTitle: { color: colors.forest, fontSize: 16, fontWeight: '900', lineHeight: 22, marginBottom: 9 },
  benefitModalBulletRow: { flexDirection: 'row', marginTop: 5 },
  benefitModalBullet: { color: colors.brown, fontSize: 16, fontWeight: '900', lineHeight: 21, marginRight: 8 },
  benefitModalBulletText: { color: colors.muted, flex: 1, fontSize: 14, lineHeight: 21 },
  benefitModalDone: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 14, justifyContent: 'center', marginTop: 5, minHeight: 50 },
  benefitModalDoneText: { color: colors.warmWhite, fontSize: 16, fontWeight: '900' },
  siteModalBackdrop: { alignItems: 'center', backgroundColor: 'rgba(18, 34, 23, 0.76)', flex: 1, justifyContent: 'center', padding: 18 },
  siteModalCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 24, borderWidth: 1, maxWidth: 520, overflow: 'hidden', width: '100%' },
  siteModalClose: { alignItems: 'center', backgroundColor: colors.warmWhite, borderColor: colors.forest, borderRadius: 18, borderWidth: 1, height: 36, justifyContent: 'center', position: 'absolute', right: 14, top: 14, width: 36, zIndex: 1 },
  siteModalCloseText: { color: colors.forest, fontSize: 27, fontWeight: '400', lineHeight: 30 },
  siteModalImage: { backgroundColor: colors.lightGreen, height: 260, width: '100%' },
  siteModalImageFallback: { alignItems: 'center', backgroundColor: colors.lightGreen, height: 260, justifyContent: 'center', width: '100%' },
  siteModalImageFallbackText: { color: colors.forest, fontSize: 28, fontWeight: '900', letterSpacing: 1.5 },
  siteModalCopy: { padding: 20 },
  siteModalName: { color: colors.forest, fontSize: 23, fontWeight: '900', lineHeight: 29 },
  siteModalLocation: { color: colors.brown, fontSize: 14, fontWeight: '800', marginTop: 4 },
  siteModalDescription: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 13 },
  siteModalHighlights: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  siteModalPill: { backgroundColor: colors.lightGreen, borderRadius: 999, color: colors.olive, fontSize: 12, fontWeight: '900', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 7 },
  siteModalRating: { color: colors.brown, fontSize: 13, fontWeight: '900' },
});
