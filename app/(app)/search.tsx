import * as Location from 'expo-location';
import { Image as ExpoImage } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

import { colors } from '../../constants/theme';
import { memberUi } from '../../constants/member-ui';
import { HostPageGuide } from '../../components/host-page-guide';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../services/auth-context';
import type { Property } from '../../types/property';

type DiscoverImage = {
  id: string;
  property_id: string;
  storage_path: string;
  display_order: number;
  is_cover: boolean;
  signed_url?: string;
};

type DiscoverProperty = Property & {
  images: DiscoverImage[];
  amenities: string[];
};

type GuestPromotion = {
  id: string;
  property_id: string;
  message: string;
  image_path: string | null;
  image_url?: string | null;
};

const amenityFilters = [
  { code: 'water', label: 'Water bowl' },
  { code: 'shade', label: 'Shade' },
  { code: 'picnic_table', label: 'Picnic table' },
  { code: 'restroom', label: 'Restroom' },
  { code: 'parking', label: 'Parking' },
  { code: 'poop_bags', label: '💩 Poop bags' },
  { code: 'trash_can', label: 'Trash can' },
  { code: 'wheelchair_accessible', label: 'Wheelchair accessible' },
] as const;

const activityFilters = [
  { code: 'tennis_ball', label: 'Play area' },
  { code: 'frisbee', label: 'Frisbee space' },
  { code: 'agility_equipment', label: 'Agility equipment' },
] as const;

const propertyFeatureFilters = [
  { code: 'swimming_pool', label: 'Swimming pool' },
  { code: 'agility_course', label: 'Agility course' },
  { code: 'hiking_trails', label: 'Hiking trails' },
  { code: 'lake_access', label: 'Lake access' },
] as const;

export default function SearchScreen() {
  const { isMember, session } = useAuth();
  const [query, setQuery] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [nearbyPropertyIds, setNearbyPropertyIds] = useState<string[]>([]);
  const [properties, setProperties] = useState<DiscoverProperty[]>([]);
  const [promotionsByProperty, setPromotionsByProperty] = useState<
    Record<string, GuestPromotion>
  >({});
  const [completedReservationCounts, setCompletedReservationCounts] = useState<
    Record<string, number>
  >({});
  const [favoritePropertyIds, setFavoritePropertyIds] = useState<string[]>([]);
  const [favoriteSavingId, setFavoriteSavingId] = useState<string | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [requiresFullFence, setRequiresFullFence] = useState(false);
  const [minimumFenceHeight, setMinimumFenceHeight] = useState(0);
  const [minimumAcreage, setMinimumAcreage] = useState(0);
  const [maximumHourlyRate, setMaximumHourlyRate] = useState(0);
  const [minimumRating, setMinimumRating] = useState(0);
  const [hasSavedSearchPreferences, setHasSavedSearchPreferences] = useState(false);
  const [isSavingSearchPreferences, setIsSavingSearchPreferences] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    null
  );
  const [expandedPromotion, setExpandedPromotion] =
    useState<GuestPromotion | null>(null);

  const normalizedQuery = query.trim().toLowerCase();
  const isZipSearch = /^\d{5}(?:-\d{4})?$/.test(normalizedQuery);

  const filteredProperties = useMemo(() => {
    const nearbyPropertyPositions = new Map(
      nearbyPropertyIds.map((propertyId, index) => [propertyId, index])
    );

    const matchingProperties = properties.filter((property) => {
      const searchableText = [
        property.name,
        property.short_description,
        property.city,
        property.state,
        property.postal_code,
      ]
        .join(' ')
        .toLowerCase();

      const matchesQuery = isZipSearch
        ? nearbyPropertyPositions.has(property.id)
        : !normalizedQuery || searchableText.includes(normalizedQuery);
      const matchesFence =
        !requiresFullFence || property.is_fully_fenced;
      const matchesFenceHeight =
        minimumFenceHeight === 0 ||
        (property.fence_height_feet ?? 0) >= minimumFenceHeight;
      const matchesAcreage =
        minimumAcreage === 0 || (property.acreage ?? 0) >= minimumAcreage;
      const matchesPrice =
        maximumHourlyRate === 0 || property.price_per_hour <= maximumHourlyRate;
      const matchesRating =
        minimumRating === 0 || (property.average_rating ?? 0) >= minimumRating;
      const matchesAmenities = selectedAmenities.every((amenity) =>
        property.amenities.includes(amenity)
      );

      return (
        matchesQuery &&
        matchesFence &&
        matchesFenceHeight &&
        matchesAcreage &&
        matchesPrice &&
        matchesRating &&
        matchesAmenities
      );
    });

    return isZipSearch
      ? matchingProperties.sort(
          (left, right) =>
            (nearbyPropertyPositions.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
            (nearbyPropertyPositions.get(right.id) ?? Number.MAX_SAFE_INTEGER)
        )
      : matchingProperties;
  }, [
    minimumAcreage,
    minimumFenceHeight,
    maximumHourlyRate,
    minimumRating,
    nearbyPropertyIds,
    normalizedQuery,
    properties,
    requiresFullFence,
    selectedAmenities,
    isZipSearch,
  ]);

  const memberId = isMember ? session?.user.id : undefined;

  useEffect(() => {
    let isActive = true;

    const loadSavedSearchPreferences = async () => {
      if (!memberId) {
        if (isActive) setHasSavedSearchPreferences(false);
        return;
      }

      const { data, error } = await supabase
        .from('member_search_preferences')
        .select('selected_amenities, requires_full_fence, minimum_fence_height, minimum_acreage, maximum_hourly_rate, minimum_rating')
        .eq('user_id', memberId)
        .maybeSingle();

      if (!isActive || error || !data) {
        if (isActive) setHasSavedSearchPreferences(false);
        return;
      }

      setSelectedAmenities(data.selected_amenities ?? []);
      setRequiresFullFence(data.requires_full_fence);
      setMinimumFenceHeight(Number(data.minimum_fence_height ?? 0));
      setMinimumAcreage(Number(data.minimum_acreage ?? 0));
      setMaximumHourlyRate(Number(data.maximum_hourly_rate ?? 0));
      setMinimumRating(Number(data.minimum_rating ?? 0));
      setHasSavedSearchPreferences(true);
    };

    void loadSavedSearchPreferences();

    return () => {
      isActive = false;
    };
  }, [memberId]);

  const loadProperties = useCallback(async () => {
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('properties')
      .select(
        `
          id,
          host_id,
          name,
          short_description,
          city,
          state,
          postal_code,
          price_per_hour,
          acreage,
          is_fully_fenced,
          fence_height_feet,
          instant_book,
          average_rating,
          review_count,
          hero_image_url,
          is_published,
          created_at,
          updated_at
        `
      )
      .eq('is_published', true)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setProperties([]);
      return;
    }

    const propertyRows = (data ?? []) as Property[];
    const { data: reviewRows } = propertyRows.length > 0
      ? await supabase.from('booking_reviews').select('property_id, bone_rating').eq('review_type', 'guest_to_host').in('property_id', propertyRows.map((property) => property.id))
      : { data: [] as { property_id: string; bone_rating: number }[] };
    const ratingsByProperty = new Map<string, number[]>();
    (reviewRows ?? []).forEach((review) => ratingsByProperty.set(review.property_id, [...(ratingsByProperty.get(review.property_id) ?? []), review.bone_rating]));
    const ratedPropertyRows = propertyRows.map((property) => {
      const ratings = ratingsByProperty.get(property.id) ?? [];
      return ratings.length === 0 ? property : { ...property, average_rating: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length, review_count: ratings.length };
    });
    const propertyIds = propertyRows.map((property) => property.id);

    if (propertyIds.length === 0) {
      setProperties([]);
      setFavoritePropertyIds([]);
      setPromotionsByProperty({});
      setCompletedReservationCounts({});
      return;
    }

    const [
      imageResult,
      amenityResult,
      favoriteResult,
      promotionResult,
      completedReservationCountResults,
    ] = await Promise.all([
      supabase
        .from('property_images')
        .select('id, property_id, storage_path, display_order, is_cover')
        .in('property_id', propertyIds)
        .order('display_order'),
      supabase
        .from('property_amenities')
        .select('property_id, amenity_code')
        .in('property_id', propertyIds),
      memberId
        ? supabase
            .from('property_follows')
            .select('property_id')
            .eq('member_id', memberId)
            .in('property_id', propertyIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('local_promotions')
        .select('id, property_id, message, image_path')
        .eq('status', 'active')
        .in('property_id', propertyIds),
      Promise.all(
        propertyIds.map(async (propertyId) => {
          const { data, error: countError } = await supabase.rpc(
            'get_completed_reservation_count',
            { p_property_id: propertyId }
          );

          return {
            propertyId,
            count: countError || typeof data !== 'number' ? null : data,
          };
        })
      ),
    ]);

    setFavoritePropertyIds(
      favoriteResult.error ? [] : (favoriteResult.data ?? []).map((favorite) => favorite.property_id)
    );

    const imageRows = (imageResult.error ? [] : imageResult.data ?? []) as DiscoverImage[];
    const imagePaths = imageRows.map((image) => image.storage_path);
    const { data: signedImages } = imagePaths.length
      ? await supabase.storage.from('property-images').createSignedUrls(imagePaths, 60 * 60)
      : { data: [] as { path: string; signedUrl: string }[] };
    const imageUrlsByPath = new Map(
      (signedImages ?? []).flatMap((image) =>
        image.path && image.signedUrl ? [[image.path, image.signedUrl] as const] : []
      )
    );
    const imagesWithUrls = imageRows.map((image) => ({
      ...image,
      signed_url: imageUrlsByPath.get(image.storage_path),
    }));

    const promotionRows = (promotionResult.error
      ? []
      : promotionResult.data ?? []) as GuestPromotion[];
    const promotionImagePaths = promotionRows
      .map((promotion) => promotion.image_path)
      .filter((path): path is string => Boolean(path));
    const { data: promotionSignedUrls } = promotionImagePaths.length
      ? await supabase.storage
          .from('promotion-images')
          .createSignedUrls(promotionImagePaths, 60 * 60)
      : { data: [] as { path: string; signedUrl: string }[] };
    const promotionUrlsByPath = new Map(
      (promotionSignedUrls ?? []).flatMap((file) =>
        file.path && file.signedUrl ? [[file.path, file.signedUrl]] : []
      )
    );
    const nextPromotionsByProperty = promotionRows.reduce<
      Record<string, GuestPromotion>
    >((groupedPromotions, promotion) => {
      groupedPromotions[promotion.property_id] = {
        ...promotion,
        image_url: promotion.image_path
          ? promotionUrlsByPath.get(promotion.image_path) ?? null
          : null,
      };
      return groupedPromotions;
    }, {});
    void Promise.all(
      promotionRows.map((promotion) =>
        supabase.rpc('record_local_promotion_engagement', {
          p_promotion_id: promotion.id,
          p_action: 'viewed',
        })
      )
    );

    const amenitiesByProperty = (amenityResult.error ? [] : amenityResult.data ?? []).reduce<Record<string, string[]>>(
      (groupedAmenities, amenity) => {
        groupedAmenities[amenity.property_id] = [
          ...(groupedAmenities[amenity.property_id] ?? []),
          amenity.amenity_code,
        ];
        return groupedAmenities;
      },
      {}
    );

    const imagesByProperty = imagesWithUrls.reduce<Record<string, DiscoverImage[]>>(
      (groupedImages, image) => {
        groupedImages[image.property_id] = [
          ...(groupedImages[image.property_id] ?? []),
          image,
        ];
        return groupedImages;
      },
      {}
    );

    setProperties(
      ratedPropertyRows.map((property) => ({
        ...property,
        images: imagesByProperty[property.id] ?? [],
        amenities: amenitiesByProperty[property.id] ?? [],
      }))
    );
    setPromotionsByProperty(nextPromotionsByProperty);
    setCompletedReservationCounts(
      completedReservationCountResults.reduce<Record<string, number>>(
        (counts, result) => {
          if (result.count !== null) counts[result.propertyId] = result.count;
          return counts;
        },
        {}
      )
    );
  }, [memberId]);

  useEffect(() => {
    const initialize = async () => {
      try {
        setIsLoading(true);
        await loadProperties();
      } catch {
        setErrorMessage(
          'We could not load properties. Please try again.'
        );
      } finally {
        setIsLoading(false);
      }
    };

    void initialize();
  }, [loadProperties]);

  useEffect(() => {
    let isActive = true;

    if (!isZipSearch) {
      setNearbyPropertyIds([]);
      return () => {
        isActive = false;
      };
    }

    const loadNearbyProperties = async () => {
      const { data, error } = await supabase.functions.invoke('search-properties-near-location', {
        body: { query: normalizedQuery },
      });

      if (!isActive) return;
      if (error || data?.error) {
        setNearbyPropertyIds([]);
        setErrorMessage(data?.error ?? error?.message ?? 'We could not search this ZIP code.');
        return;
      }

      setErrorMessage(null);
      setNearbyPropertyIds(
        Array.isArray(data?.propertyIds)
          ? data.propertyIds.filter((propertyId: unknown): propertyId is string => typeof propertyId === 'string')
          : []
      );
    };

    void loadNearbyProperties();

    return () => {
      isActive = false;
    };
  }, [isZipSearch, normalizedQuery]);

  const handleRefresh = async () => {
    try {
      setIsRefreshing(true);
      await loadProperties();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleUseCurrentLocation = async () => {
    if (isLocating) return;

    try {
      setIsLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== 'granted') {
        Alert.alert(
          'Location permission needed',
          'Allow location access to search for private spaces in your city or ZIP code.'
        );
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const searchTerm = Platform.OS === 'web'
        ? await resolveWebSearchLocation(location.coords.latitude, location.coords.longitude)
        : await resolveNativeSearchLocation(location.coords);

      if (!searchTerm) {
        Alert.alert(
          'Location unavailable',
          'We could not determine a city or ZIP code from your location. Try searching by city or ZIP code instead.'
        );
        return;
      }

      setQuery(searchTerm);
    } catch {
      Alert.alert(
        'Unable to use your location',
        'Try again in a moment, or search by city or ZIP code instead.'
      );
    } finally {
      setIsLocating(false);
    }
  };

  const resolveNativeSearchLocation = async (coords: Location.LocationObjectCoords) => {
    const [address] = await Location.reverseGeocodeAsync(coords);
    return address?.postalCode ?? address?.city ?? null;
  };

  const resolveWebSearchLocation = async (latitude: number, longitude: number) => {
    const { data, error } = await supabase.functions.invoke('resolve-search-location', {
      body: { latitude, longitude },
    });
    if (error || data?.error) {
      throw new Error(data?.error ?? error?.message ?? 'Unable to look up this location.');
    }
    return typeof data?.searchTerm === 'string' ? data.searchTerm : null;
  };

  const activeFilterCount =
    selectedAmenities.length +
    Number(requiresFullFence) +
    Number(minimumFenceHeight > 0) +
    Number(minimumAcreage > 0) +
    Number(maximumHourlyRate > 0) +
    Number(minimumRating > 0);

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((current) =>
      current.includes(amenity)
        ? current.filter((item) => item !== amenity)
        : [...current, amenity]
    );
  };

  const clearFilters = () => {
    setSelectedAmenities([]);
    setRequiresFullFence(false);
    setMinimumFenceHeight(0);
    setMinimumAcreage(0);
    setMaximumHourlyRate(0);
    setMinimumRating(0);
  };

  const saveSearchPreferences = async () => {
    if (!memberId) {
      Alert.alert(
        'Sign in to save your search',
        'Create or sign in to a member account to save search preferences for future visits.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Sign in', onPress: () => router.push('/sign-in') },
        ]
      );
      return;
    }

    try {
      setIsSavingSearchPreferences(true);
      const { error } = await supabase.from('member_search_preferences').upsert(
        {
          user_id: memberId,
          selected_amenities: selectedAmenities,
          requires_full_fence: requiresFullFence,
          minimum_fence_height: minimumFenceHeight,
          minimum_acreage: minimumAcreage,
          maximum_hourly_rate: maximumHourlyRate,
          minimum_rating: minimumRating,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      if (error) throw error;

      setHasSavedSearchPreferences(true);
      Alert.alert(
        'Search preferences saved',
        'ROVAH will use these filters whenever you return to search. You can change or reset them anytime.'
      );
    } catch {
      Alert.alert(
        'Unable to save preferences',
        'Your current filters are still active. Please try saving again.'
      );
    } finally {
      setIsSavingSearchPreferences(false);
    }
  };

  const toggleFavorite = async (propertyId: string) => {
    if (!memberId) {
      Alert.alert(
        'Sign in to follow sites',
        'Create or sign in to a member account to follow private spaces.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Sign In', onPress: () => router.push('/sign-in') },
        ]
      );
      return;
    }

    const isFavorite = favoritePropertyIds.includes(propertyId);

    try {
      setFavoriteSavingId(propertyId);

      const { error } = isFavorite
        ? await supabase
            .from('property_follows')
            .delete()
            .eq('member_id', memberId)
            .eq('property_id', propertyId)
        : await supabase
            .from('property_follows')
            .insert({ member_id: memberId, property_id: propertyId });

      if (error) {
        Alert.alert('Unable to update follow', error.message);
        return;
      }

      setFavoritePropertyIds((current) =>
        isFavorite
          ? current.filter((id) => id !== propertyId)
          : [...current, propertyId]
      );
    } finally {
      setFavoriteSavingId(null);
    }
  };

  const renderProperty = ({ item }: { item: DiscoverProperty }) => {
    const location = `${item.city}, ${item.state}`;

    let fenceLabel = 'Not fully fenced';

    if (item.is_fully_fenced) {
      fenceLabel = item.fence_height_feet
        ? `${item.fence_height_feet}-ft fence`
        : 'Fully fenced';
    }

    const acreageLabel =
      item.acreage !== null
        ? `${item.acreage} acre${item.acreage === 1 ? '' : 's'}`
        : 'Acreage not listed';

    const mediaImages = item.images.filter((image) => image.signed_url).slice(0, 3);
    const fallbackImageUrl =
      item.images.find((image) => image.is_cover)?.signed_url ??
      item.images[0]?.signed_url ??
      item.hero_image_signed_url ??
      item.hero_image_url;
    const shortDescription = item.short_description.replace(/\s+/g, ' ').trim();
    const hasShortDescription = shortDescription.length > 0 && !/^(?:\.{3}|…)$/.test(shortDescription);
    const isFavorite = favoritePropertyIds.includes(item.id);
    const promotion = promotionsByProperty[item.id];
    const completedReservationCount = completedReservationCounts[item.id];

    return (
      <View style={styles.propertyCard}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (promotion) {
              void supabase.rpc('record_local_promotion_engagement', {
                p_promotion_id: promotion.id,
                p_action: 'opened',
              });
            }
            router.push(`/property/${item.id}` as never);
          }}
          style={({ pressed }) => pressed && styles.cardPressed}
        >
        {mediaImages.length > 1 ? (
          <View style={styles.propertyMediaMosaic}>
            <ExpoImage
              accessibilityLabel={`${item.name} property photo 1`}
              cachePolicy="memory-disk"
              contentFit="cover"
              priority="high"
              source={{ uri: mediaImages[0].signed_url! }}
              style={styles.propertyMediaPrimaryImage}
              transition={150}
            />
            <View style={styles.propertyMediaSecondaryColumn}>
              <ExpoImage
                accessibilityLabel={`${item.name} property photo 2`}
                cachePolicy="memory-disk"
                contentFit="cover"
                priority="high"
                source={{ uri: mediaImages[1].signed_url! }}
                style={styles.propertyMediaSecondaryImage}
                transition={150}
              />
              {mediaImages[2] ? (
                <ExpoImage
                  accessibilityLabel={`${item.name} property photo 3`}
                  cachePolicy="memory-disk"
                  contentFit="cover"
                  priority="high"
                  source={{ uri: mediaImages[2].signed_url! }}
                  style={styles.propertyMediaSecondaryImage}
                  transition={150}
                />
              ) : null}
            </View>
          </View>
        ) : fallbackImageUrl ? (
          <ExpoImage
            accessibilityLabel={`${item.name} property photo`}
            cachePolicy="memory-disk"
            contentFit="cover"
            priority="high"
            source={{ uri: fallbackImageUrl }}
            style={styles.propertyImage}
            transition={150}
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Text style={styles.imagePlaceholderIcon}>🌳</Text>

            <Text style={styles.imagePlaceholderText}>
              Property photo
            </Text>
          </View>
        )}

        {item.images.length > 3 ? (
          <View style={styles.photoCounter}>
            <Text style={styles.photoCounterText}>
              +{item.images.length - 3}
            </Text>
          </View>
        ) : null}
        </Pressable>

        <Pressable
          accessibilityLabel={
            isFavorite
              ? `Unfollow ${item.name}`
              : `Follow ${item.name}`
          }
          accessibilityRole="button"
          disabled={favoriteSavingId === item.id}
          onPress={() => void toggleFavorite(item.id)}
          style={({ pressed }) => [
            styles.favoriteButton,
            isFavorite && styles.favoriteButtonSelected,
            pressed && styles.cardPressed,
          ]}
        >
          {favoriteSavingId === item.id ? (
            <ActivityIndicator color={isFavorite ? colors.red : colors.brown} size="small" />
          ) : (
            <View style={styles.favoriteIconStack}>
              {isFavorite ? (
                <Text style={[styles.favoriteIcon, styles.favoriteIconSelected]}>♥︎</Text>
              ) : (
                <>
                  <Text style={styles.favoriteIconWhiteFill}>♥︎</Text>
                  <Text style={styles.favoriteIcon}>♡︎</Text>
                </>
              )}
            </View>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/property/${item.id}` as never)}
          style={({ pressed }) => [
            styles.propertyContent,
            pressed && styles.cardPressed,
          ]}
        >
          <View style={styles.propertyHeader}>
            <View style={styles.propertyHeading}>
              <Text style={styles.propertyName}>{item.name}</Text>

              <Text style={styles.propertyLocation}>
                {location}
              </Text>
            </View>

            {item.instant_book ? (
              <View style={styles.instantBookBadge}>
                <Text style={styles.instantBookText}>
                  Instant Book
                </Text>
              </View>
            ) : null}
          </View>

          <View style={{ alignItems: 'flex-start', marginTop: 8 }}>
            <Text style={{ color: colors.brown, fontSize: 14, fontWeight: '900' }}>★ {Number(item.average_rating).toFixed(1)} guest rating</Text>
          </View>

          {completedReservationCount !== undefined ? (
            <Text style={styles.completedVisitsText}>
              {completedReservationCount} completed {completedReservationCount === 1 ? 'visit' : 'visits'}
            </Text>
          ) : null}

          {hasShortDescription ? (
            <Text numberOfLines={2} style={styles.propertyDescription}>
              {shortDescription}
            </Text>
          ) : null}

          <View style={styles.detailRow}>
            <Text style={styles.detailText}>
              {acreageLabel}
            </Text>

            <Text style={styles.detailDot}>•</Text>

            <Text style={styles.detailText}>{fenceLabel}</Text>
          </View>

          <View style={styles.propertyFooter}>
            <Text style={styles.priceText}>
              ${Number(item.price_per_hour).toFixed(0)}
              <Text style={styles.priceUnit}> / hour</Text>
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityLabel={`Message the host of ${item.name}`}
          accessibilityRole="button"
          onPress={() => router.push(`/messages/${item.id}` as never)}
          style={({ pressed }) => [styles.messageHostButton, pressed && styles.cardPressed]}
        >
          <Text style={styles.messageHostIcon}>💬</Text>
          <Text style={styles.messageHostText}>Message Host</Text>
        </Pressable>
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.safeArea}>
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#263A24" />

          <Text style={styles.stateText}>
            Finding places to Unleash...
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.safeArea}>
      <FlatList
        contentContainerStyle={styles.listContent}
        data={filteredProperties}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <View style={styles.searchHero}>
              <Image
                accessibilityLabel="From city streets to freedom in minutes"
                resizeMode="contain"
                source={require('../../assets/images/rovah-search-header.png')}
                style={styles.searchHeroImage}
              />
            </View>

            <View style={styles.searchHeaderContent}>
            <View style={styles.searchPanel}>
              <Text style={styles.growthMessage}>Stay with us as we grow and add new properties for our guests.</Text>

              <View style={styles.hiddenSearchControls}>
              <TextInput
                accessibilityLabel="Search by city, ZIP code, or property name"
                autoCapitalize="words"
                autoCorrect={false}
                onChangeText={setQuery}
                placeholder="City, ZIP code, or property name"
                placeholderTextColor="#8A877D"
                returnKeyType="search"
                style={styles.searchInput}
                value={query}
              />

              <View style={styles.searchPanelActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ busy: isLocating }}
                  disabled={isLocating}
                  onPress={() => void handleUseCurrentLocation()}
                  style={[styles.locationButton, isLocating && styles.locationButtonDisabled]}
                >
                  <Text style={styles.locationButtonText}>
                    ◎ Use my current location
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setIsFilterOpen(true)}
                  style={styles.searchFilterButton}
                >
                  <Text style={styles.searchFilterButtonText}>
                    {activeFilterCount > 0
                      ? `Filter (${activeFilterCount})`
                      : 'Filter'}
                  </Text>
                </Pressable>
              </View>

              {isZipSearch ? (
                <Text style={styles.zipSearchHint}>
                  Showing spaces within 50 miles, nearest first.
                </Text>
              ) : null}

              {hasSavedSearchPreferences ? (
                <Text style={styles.savedSearchHint}>
                  Your saved search preferences are applied. Open Filter to update them.
                </Text>
              ) : null}
              </View>

            </View>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Image
              accessibilityLabel="Dog searching for a private space"
              resizeMode="contain"
              source={require('../../assets/images/k9-8.png')}
              style={styles.emptySearchImage}
            />

            <Text style={styles.emptyTitle}>
              {errorMessage
                ? 'Unable to load properties'
                : normalizedQuery
                  ? 'No matching spaces found'
                  : 'Private spaces are coming soon'}
            </Text>

            <Text style={styles.emptyDescription}>
              {errorMessage
                ? errorMessage
                : normalizedQuery
                  ? 'Try another city, ZIP code, or property name.'
                  : 'Published ROVAH properties will appear here as hosts complete their listings.'}
            </Text>

            {errorMessage ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleRefresh}
                style={styles.retryButton}
              >
                <Text style={styles.retryButtonText}>
                  Try Again
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <HostPageGuide
            title="How to find your place to Unleash"
            intro="Use this page to find a private space that fits your dog and the Unleash you have in mind."
            tone="forest"
            steps={[
              { title: 'Search your area', text: 'Enter a city, ZIP code, or property name. You can also use your current location.' },
              { title: 'Use filters', text: 'Open Search Filter to narrow results by fencing, size, amenities, or other site features.' },
              { title: 'Open a listing', text: 'Review photos, rules, amenities, host details, local time, and available dates before booking.' },
              { title: 'Follow a favorite', text: 'Tap the heart on a listing to save it to Favorite Places for a future Unleash.' },
            ]}
          />
        }
        ItemSeparatorComponent={() => <View style={styles.propertySeparator} />}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor="#263A24"
          />
        }
        renderItem={renderProperty}
        showsVerticalScrollIndicator={false}
      />

      <Modal
        animationType="slide"
        transparent
        visible={isFilterOpen}
        onRequestClose={() => setIsFilterOpen(false)}
      >
        <View style={styles.filterBackdrop}>
          <View style={styles.filterSheet}>
            <View style={styles.filterHeader}>
              <View>
                <Text style={styles.filterEyebrow}>REFINE YOUR SEARCH</Text>
                <Text style={styles.filterTitle}>Filter search</Text>
              </View>
              <Pressable
                accessibilityLabel="Close filters"
                accessibilityRole="button"
                onPress={() => setIsFilterOpen(false)}
                style={styles.closeFiltersButton}
              >
                <Text style={styles.closeFiltersText}>×</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.filterSectionTitle}>Fencing</Text>
              <View style={styles.filterChipRow}>
                <FilterChip
                  label="Fully fenced"
                  selected={requiresFullFence}
                  onPress={() => setRequiresFullFence((current) => !current)}
                />
                {[4, 5, 6].map((height) => (
                  <FilterChip
                    key={height}
                    label={`${height}+ ft fence`}
                    selected={minimumFenceHeight === height}
                    onPress={() =>
                      setMinimumFenceHeight((current) =>
                        current === height ? 0 : height
                      )
                    }
                  />
                ))}
              </View>

              <Text style={styles.filterSectionTitle}>Guest rating</Text>
              <View style={styles.filterChipRow}>
                {[4, 4.5, 4.8].map((rating) => (
                  <FilterChip
                    key={rating}
                    label={`${rating}+`}
                    selected={minimumRating === rating}
                    onPress={() =>
                      setMinimumRating((current) =>
                        current === rating ? 0 : rating
                      )
                    }
                  />
                ))}
              </View>

              <Text style={styles.filterSectionTitle}>Amenities</Text>
              <View style={styles.filterChipRow}>
                {amenityFilters.map((amenity) => (
                  <FilterChip
                    key={amenity.code}
                    label={amenity.label}
                    selected={selectedAmenities.includes(amenity.code)}
                    onPress={() => toggleAmenity(amenity.code)}
                  />
                ))}
              </View>

              <Text style={styles.filterSectionTitle}>Activities</Text>
              <View style={styles.filterChipRow}>
                {activityFilters.map((activity) => (
                  <FilterChip
                    key={activity.code}
                    label={activity.label}
                    selected={selectedAmenities.includes(activity.code)}
                    onPress={() => toggleAmenity(activity.code)}
                  />
                ))}
              </View>

              <Text style={styles.filterSectionTitle}>Property Features</Text>
              <View style={styles.filterChipRow}>
                {propertyFeatureFilters.map((feature) => (
                  <FilterChip
                    key={feature.code}
                    label={feature.label}
                    selected={selectedAmenities.includes(feature.code)}
                    onPress={() => toggleAmenity(feature.code)}
                  />
                ))}
              </View>

              <Text style={styles.filterSectionTitle}>Property size</Text>
              <View style={styles.filterChipRow}>
                {[0.25, 0.5, 1, 2, 5, 10].map((acreage) => (
                  <FilterChip
                    key={acreage}
                    label={`${acreage}+ ${acreage === 1 ? 'acre' : 'acres'}`}
                    selected={minimumAcreage === acreage}
                    onPress={() =>
                      setMinimumAcreage((current) =>
                        current === acreage ? 0 : acreage
                      )
                    }
                  />
                ))}
              </View>

              <Text style={styles.filterSectionTitle}>Hourly price</Text>
              <View style={styles.filterChipRow}>
                {[10, 15, 20, 30, 50].map((price) => (
                  <FilterChip
                    key={price}
                    label={`Up to $${price}`}
                    selected={maximumHourlyRate === price}
                    onPress={() =>
                      setMaximumHourlyRate((current) =>
                        current === price ? 0 : price
                      )
                    }
                  />
                ))}
              </View>

            </ScrollView>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ busy: isSavingSearchPreferences }}
              disabled={isSavingSearchPreferences}
              onPress={() => void saveSearchPreferences()}
              style={[styles.saveSearchPreferencesButton, isSavingSearchPreferences && styles.disabledButton]}
            >
              {isSavingSearchPreferences ? (
                <ActivityIndicator color={colors.forest} />
              ) : (
                <Text style={styles.saveSearchPreferencesText}>
                  {hasSavedSearchPreferences ? 'Update my saved search' : 'Save as my search preferences'}
                </Text>
              )}
            </Pressable>

            <View style={styles.filterActions}>
              <Pressable
                accessibilityRole="button"
                onPress={clearFilters}
                style={styles.clearFiltersButton}
              >
                <Text style={styles.clearFiltersText}>Clear All</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setIsFilterOpen(false)}
                style={styles.applyFiltersButton}
              >
                <Text style={styles.applyFiltersText}>
                  Show {filteredProperties.length}{' '}
                  {filteredProperties.length === 1 ? 'Space' : 'Spaces'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={Boolean(expandedPromotion?.image_url)}
        onRequestClose={() => setExpandedPromotion(null)}
      >
        <View style={styles.promotionViewerBackdrop}>
          <Pressable
            accessibilityLabel="Close promotion photo"
            accessibilityRole="button"
            onPress={() => setExpandedPromotion(null)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.promotionViewerCard}>
            <Pressable
              accessibilityLabel="Close promotion photo"
              accessibilityRole="button"
              onPress={() => setExpandedPromotion(null)}
              style={styles.promotionViewerClose}
            >
              <Text style={styles.promotionViewerCloseText}>Close</Text>
            </Pressable>
            {expandedPromotion?.image_url ? (
              <Image
                accessibilityLabel="Expanded promotion photo"
                resizeMode="contain"
                source={{ uri: expandedPromotion.image_url }}
                style={styles.promotionViewerImage}
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function FilterChip({
  label,
  onPress,
  selected,
}: {
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.filterChip, selected && styles.filterChipSelected]}
    >
      <Text style={[styles.filterChipText, selected && styles.filterChipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAEDDD',
  },

  searchHero: {
    aspectRatio: 941 / 1355,
    marginHorizontal: -20,
    width: 'auto',
  },
  searchHeroImage: { height: '100%', width: '100%' },
  searchHeaderContent: { zIndex: 1 },


  listContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 148,
  },

  backButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    marginBottom: 12,
  },

  backButtonText: {
    color: colors.forest,
    fontSize: 16,
    fontWeight: '800',
  },

  eyebrow: {
    color: colors.brown,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 7,
  },

  title: { ...memberUi.pageTitle, marginBottom: 10 },

  subtitle: { ...memberUi.pageDescription, marginBottom: 8, marginTop: 0 },

  hostReturnLink: {
    alignSelf: 'flex-start',
    marginBottom: 10,
  },

  hostReturnLinkText: {
    color: colors.brown,
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },

  searchPanel: {
    backgroundColor: colors.warmWhite,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    marginTop: -68,
    padding: 18,
    marginBottom: 14,
  },

  inputLabel: {
    color: colors.forest,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 8,
  },

  searchInput: {
    minHeight: 54,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.cream,
    color: colors.forest,
    fontSize: 16,
    paddingHorizontal: 15,
  },

  locationButton: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },

  growthMessage: {
    color: colors.forest,
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 24,
    textAlign: 'center',
  },

  hiddenSearchControls: { display: 'none' },

  locationButtonDisabled: {
    opacity: 0.6,
  },

  locationButtonText: {
    color: colors.brown,
    fontSize: 14,
    fontWeight: '800',
  },

  zipSearchHint: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 6,
  },

  savedSearchHint: {
    color: colors.olive,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 8,
  },

  searchPanelActions: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },

  searchFilterButton: {
    alignItems: 'center',
    borderColor: colors.brown,
    borderRadius: 16,
    borderWidth: 2,
    justifyContent: 'center',
    marginLeft: 12,
    minHeight: 32,
    paddingHorizontal: 11,
  },

  searchFilterButtonText: {
    color: colors.brown,
    fontSize: 12,
    fontWeight: '800',
  },

  filterBackdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
    flex: 1,
    justifyContent: 'flex-end',
  },

  filterSheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '86%',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 22,
  },

  filterHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },

  filterEyebrow: {
    color: colors.brown,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
  },

  filterTitle: {
    color: colors.forest,
    fontSize: 25,
    fontWeight: '900',
    marginTop: 3,
  },

  closeFiltersButton: {
    alignItems: 'center',
    backgroundColor: colors.warmWhite,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },

  closeFiltersText: {
    color: colors.forest,
    fontSize: 26,
    fontWeight: '500',
    lineHeight: 29,
  },

  filterSectionTitle: {
    color: colors.forest,
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 10,
    marginTop: 16,
  },

  filterChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  filterChip: {
    backgroundColor: colors.warmWhite,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },

  filterChipSelected: {
    backgroundColor: colors.forest,
    borderColor: colors.forest,
  },

  filterChipText: {
    color: colors.forest,
    fontSize: 13,
    fontWeight: '800',
  },

  filterChipTextSelected: {
    color: colors.warmWhite,
  },

  filterActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },

  saveSearchPreferencesButton: {
    alignItems: 'center',
    borderColor: colors.forest,
    borderRadius: 13,
    borderWidth: 1,
    justifyContent: 'center',
    marginTop: 16,
    minHeight: 48,
  },

  saveSearchPreferencesText: {
    color: colors.forest,
    fontSize: 14,
    fontWeight: '900',
  },

  disabledButton: {
    opacity: 0.6,
  },

  clearFiltersButton: {
    alignItems: 'center',
    borderColor: colors.brown,
    borderRadius: 13,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 52,
  },

  clearFiltersText: {
    color: colors.brown,
    fontSize: 15,
    fontWeight: '900',
  },

  applyFiltersButton: {
    alignItems: 'center',
    backgroundColor: colors.forest,
    borderRadius: 13,
    flex: 2,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: 10,
  },

  applyFiltersText: {
    color: colors.warmWhite,
    fontSize: 15,
    fontWeight: '900',
  },

  propertyCard: {
    overflow: 'hidden',
    backgroundColor: colors.warmWhite,
    borderWidth: 2,
    borderColor: colors.brown,
    borderRadius: 20,
  },

  propertySeparator: {
    backgroundColor: '#D5D5D1',
    height: 1,
    marginVertical: 14,
  },

  imagePlaceholder: {
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lightGreen,
  },

  propertyImage: {
    height: 210,
    width: '100%',
  },

  propertyMediaMosaic: {
    backgroundColor: colors.lightGreen,
    flexDirection: 'row',
    gap: 2,
    height: 210,
    overflow: 'hidden',
  },

  propertyMediaPrimaryImage: {
    flex: 1.65,
    height: '100%',
  },

  propertyMediaSecondaryColumn: {
    flex: 1,
    gap: 2,
  },

  propertyMediaSecondaryImage: {
    flex: 1,
    width: '100%',
  },

  photoCounter: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(38, 58, 36, 0.88)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },

  favoriteButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    position: 'absolute',
    right: 10,
    top: 10,
    width: 44,
  },

  favoriteButtonSelected: {
    backgroundColor: 'transparent',
  },

  favoriteIconStack: {
    alignItems: 'center',
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  favoriteIcon: {
    color: colors.red,
    fontSize: 30,
    fontWeight: '900',
    lineHeight: 34,
    position: 'absolute',
  },
  favoriteIconWhiteFill: {
    color: colors.warmWhite,
    fontSize: 30,
    fontWeight: '900',
    lineHeight: 34,
    position: 'absolute',
  },

  favoriteIconSelected: {
    color: colors.red,
  },

  photoCounterText: {
    color: colors.warmWhite,
    fontSize: 12,
    fontWeight: '900',
  },

  imagePlaceholderIcon: {
    fontSize: 42,
  },

  imagePlaceholderText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
  },

  propertyContent: {
    padding: 17,
  },

  promotionCard: {
    backgroundColor: '#EDF1E5',
    borderColor: '#CBD1BD',
    borderTopWidth: 1,
    padding: 14,
  },

  promotionEyebrow: {
    color: colors.brown,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },

  promotionImageButton: {
    aspectRatio: 16 / 9,
    borderRadius: 12,
    marginTop: 9,
    overflow: 'hidden',
    width: '100%',
  },

  promotionImage: {
    height: '100%',
    width: '100%',
  },

  promotionMessage: {
    color: colors.forest,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },

  promotionViewerBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(16, 24, 15, 0.84)',
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },

  promotionViewerCard: {
    backgroundColor: colors.warmWhite,
    borderRadius: 18,
    maxHeight: '86%',
    overflow: 'hidden',
    padding: 12,
    width: '100%',
  },

  promotionViewerClose: {
    alignSelf: 'flex-end',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  promotionViewerCloseText: {
    color: colors.forest,
    fontSize: 15,
    fontWeight: '900',
  },

  promotionViewerImage: {
    aspectRatio: 1,
    maxHeight: 560,
    width: '100%',
  },

  messageHostButton: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: 48,
  },

  messageHostIcon: {
    fontSize: 17,
    marginRight: 7,
  },

  messageHostText: {
    color: colors.brown,
    fontSize: 14,
    fontWeight: '900',
  },

  propertyHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },

  propertyHeading: {
    flex: 1,
    paddingRight: 10,
  },

  propertyName: memberUi.cardTitle,

  propertyLocation: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 2,
  },

  instantBookBadge: {
    borderRadius: 12,
    backgroundColor: colors.lightGreen,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },

  instantBookText: {
    color: colors.olive,
    fontSize: 11,
    fontWeight: '900',
  },

  propertyDescription: memberUi.cardDescription,

  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 8,
  },

  detailText: {
    color: colors.forest,
    fontSize: 13,
    fontWeight: '700',
  },

  detailDot: {
    color: colors.muted,
    marginHorizontal: 7,
  },

  propertyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },

  ratingText: {
    color: colors.brown,
    fontSize: 14,
    fontWeight: '800',
  },

  completedVisitsText: {
    color: colors.olive,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 5,
  },

  priceText: {
    color: colors.forest,
    fontSize: 20,
    fontWeight: '900',
  },

  priceUnit: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
  },

  emptyState: {
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 42,
    paddingBottom: 60,
  },

  emptySearchImage: { height: 140, marginBottom: 4, width: 180 },

  emptyTitle: {
    color: colors.forest,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 15,
  },

  emptyDescription: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 10,
  },

  retryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: colors.brown,
    paddingHorizontal: 24,
    marginTop: 20,
  },

  retryButtonText: {
    color: colors.warmWhite,
    fontSize: 15,
    fontWeight: '800',
  },

  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },

  stateText: {
    color: colors.muted,
    fontSize: 15,
    marginTop: 14,
  },

  cardPressed: {
    opacity: 0.76,
    transform: [{ scale: 0.99 }],
  },
});
