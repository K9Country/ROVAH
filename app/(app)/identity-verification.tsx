import * as WebBrowser from 'expo-web-browser';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors } from '../../constants/theme';
import {
  identityStatusCopy,
  isIdentityVerificationEnabled,
  type IdentityVerificationStatus,
} from '../../lib/identity-verification';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../services/auth-context';

type VerificationRecord = {
  status: IdentityVerificationStatus;
  verified_at: string | null;
};

export default function IdentityVerificationScreen() {
  const { isHost, session } = useAuth();
  const [record, setRecord] = useState<VerificationRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!session?.user.id) return;
    setErrorMessage(null);
    const { data: refreshData, error: refreshError } = await supabase.functions.invoke(
      'refresh-identity-verification',
      { body: {} },
    );

    const { data, error } = await supabase
      .from('identity_verifications')
      .select('status, verified_at')
      .eq('user_id', session.user.id)
      .maybeSingle();

    if (error) {
      setErrorMessage('We could not load your verification status. Please try again.');
    } else {
      setRecord((refreshData?.status ? refreshData : data) as VerificationRecord | null);
      if (refreshError && !data) setErrorMessage('Optional verification is temporarily unavailable. Please try again later.');
    }
    setIsLoading(false);
  }, [session?.user.id]);

  useFocusEffect(useCallback(() => {
    setIsLoading(true);
    void loadStatus();
  }, [loadStatus]));

  const startVerification = async () => {
    if (isStarting) return;
    setIsStarting(true);
    setErrorMessage(null);
    try {
      const returnUrl = typeof window === 'undefined'
        ? undefined
        : `${window.location.origin}/identity-verification`;
      const { data, error } = await supabase.functions.invoke('start-identity-verification', {
        body: { returnUrl },
      });
      if (error) throw error;
      if (!data?.url || typeof data.url !== 'string') throw new Error('The secure verification link was unavailable.');
      await WebBrowser.openBrowserAsync(data.url);
      await loadStatus();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      setErrorMessage(message);
      Alert.alert('Unable to start verification', message);
    } finally {
      setIsStarting(false);
    }
  };

  const status = record?.status ?? 'not_started';
  const copy = identityStatusCopy[status];
  const actionLabel = status === 'verified'
    ? 'Verified'
    : status === 'requires_input'
      ? 'Continue verification'
      : 'Verify my identity';

  return (
    <View style={styles.safeArea}>
      <Stack.Screen options={{ title: 'Optional ID Verification', headerShown: true }} />
      <ScrollView contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic">
        <Text style={styles.eyebrow}>OPTIONAL TRUST & SAFETY</Text>
        <Text selectable style={styles.title}>Verify your identity</Text>
        <Text selectable style={styles.intro}>
          Add a private verification status to your ROVAH account. This is optional and does not affect browsing, reservations, or hosting.
        </Text>

        <View style={styles.statusCard}>
          <Text selectable style={styles.statusLabel}>YOUR STATUS</Text>
          {isLoading ? <ActivityIndicator color={colors.forest} /> : <>
            <Text selectable style={styles.statusTitle}>{copy.title}</Text>
            <Text selectable style={styles.statusDetail}>{copy.detail}</Text>
          </>}
        </View>

        <View style={styles.detailsCard}>
          <Text selectable style={styles.detailsTitle}>What this means</Text>
          <Text selectable style={styles.detail}>• Stripe handles the secure document and selfie check.</Text>
          <Text selectable style={styles.detail}>• ROVAH receives only a status such as “Identity verified.”</Text>
          <Text selectable style={styles.detail}>• Your ID images and document details are not shown to hosts, guests, or ROVAH staff.</Text>
          <Text selectable style={styles.detail}>• The same status is available whether you use ROVAH as a {isHost ? 'host' : 'guest'}.</Text>
        </View>

        {errorMessage ? <Text selectable style={styles.errorText}>{errorMessage}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={isStarting || isLoading || status === 'verified' || !isIdentityVerificationEnabled}
          onPress={() => void startVerification()}
          style={({ pressed }) => [styles.primaryButton, (pressed || isStarting || isLoading || status === 'verified' || !isIdentityVerificationEnabled) && styles.buttonDisabled]}
        >
          {isStarting ? <ActivityIndicator color={colors.warmWhite} /> : <Text style={styles.primaryButtonText}>{actionLabel}</Text>}
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => router.replace(isHost ? '/host-dashboard' as never : '/dashboard' as never)} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back to dashboard</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.cream, flex: 1 },
  container: { gap: 14, padding: 20, paddingBottom: 44 },
  eyebrow: { color: colors.brown, fontSize: 12, fontWeight: '900', letterSpacing: 1.1 },
  title: { color: colors.forest, fontSize: 31, fontWeight: '900', lineHeight: 37 },
  intro: { color: colors.muted, fontSize: 16, lineHeight: 23 },
  statusCard: { backgroundColor: colors.lightGreen, borderColor: '#CBD1BD', borderRadius: 18, borderWidth: 1, minHeight: 130, padding: 18 },
  statusLabel: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  statusTitle: { color: colors.forest, fontSize: 23, fontWeight: '900', marginTop: 9 },
  statusDetail: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 5 },
  detailsCard: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, gap: 9, padding: 18 },
  detailsTitle: { color: colors.forest, fontSize: 18, fontWeight: '900', marginBottom: 2 },
  detail: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  errorText: { color: '#A63E35', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  primaryButton: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 14, justifyContent: 'center', minHeight: 55, paddingHorizontal: 20 },
  primaryButtonText: { color: colors.warmWhite, fontSize: 16, fontWeight: '900' },
  buttonDisabled: { opacity: 0.55 },
  backButton: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  backButtonText: { color: colors.forest, fontSize: 14, fontWeight: '900', textDecorationLine: 'underline' },
});
