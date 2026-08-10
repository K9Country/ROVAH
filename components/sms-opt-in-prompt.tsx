import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { hasValidUsPhoneNumber } from '../lib/phone-number';
import { supabase } from '../lib/supabase';
import { SmsConsent } from './sms-consent';

type ProfileKind = 'guest' | 'host';

type SmsOptInPromptProps = {
  userId: string | undefined;
  profileKind: ProfileKind;
};

const promptVersion = 'v1';

/**
 * A one-time, voluntary SMS invitation for members who have not yet made an
 * SMS choice. It never enables SMS by default and never treats dismissal as
 * an opt-out; the user can still enable SMS later from their profile.
 */
export function SmsOptInPrompt({ userId, profileKind }: SmsOptInPromptProps) {
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState(false);
  const [phone, setPhone] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const storageKey = userId ? `rovah:sms-opt-in-prompt:${promptVersion}:${userId}` : '';
  const profileTable = profileKind === 'host' ? 'host_profiles' : 'guest_profiles';
  const profileRoute = profileKind === 'host' ? '/host' : '/profile';
  const profileLabel = profileKind === 'host' ? 'Host Profile' : 'Parent Profile';

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (!userId || !storageKey) return;
      const alreadyHandled = await AsyncStorage.getItem(storageKey);
      if (alreadyHandled) return;

      const [{ data: preference }, { data: profile }] = await Promise.all([
        supabase
          .from('sms_notification_preferences')
          .select('sms_updates')
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from(profileTable)
          .select('phone')
          .eq('user_id', userId)
          .maybeSingle(),
      ]);

      if (!active || preference?.sms_updates) return;
      setPhone(typeof profile?.phone === 'string' ? profile.phone.trim() : '');
      setVisible(true);
    };

    void load();
    return () => {
      active = false;
    };
  }, [profileTable, storageKey, userId]);

  const dismiss = async () => {
    if (storageKey) await AsyncStorage.setItem(storageKey, 'dismissed');
    setVisible(false);
  };

  const openProfile = async () => {
    await dismiss();
    router.push(profileRoute as never);
  };

  const enable = async () => {
    if (!userId || !checked || isSaving) return;
    if (!hasValidUsPhoneNumber(phone)) {
      Alert.alert('Add a mobile number', `Add a valid mobile number in ${profileLabel} before enabling text updates.`);
      return;
    }

    try {
      setIsSaving(true);
      const { error } = await supabase.rpc('set_sms_notification_preference', {
        p_enabled: true,
        p_phone: phone,
        p_source: 'profile',
      });
      if (error) throw error;
      if (storageKey) await AsyncStorage.setItem(storageKey, 'enabled');
      setVisible(false);
      Alert.alert('Text updates enabled', 'ROVAH will now send reservation and message updates to your mobile number. Reply STOP at any time to opt out.');
    } catch (error) {
      Alert.alert('Unable to enable text updates', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal animationType="fade" onRequestClose={() => void dismiss()} transparent visible={visible}>
      <View style={styles.backdrop}>
        <View accessibilityRole="alert" style={styles.card}>
          <Text style={styles.eyebrow}>OPTIONAL</Text>
          <Text style={styles.title}>Get ROVAH text updates?</Text>
          <Text style={styles.description}>Stay informed when a reservation changes or someone sends you a ROVAH message.</Text>
          {hasValidUsPhoneNumber(phone) ? (
            <SmsConsent checked={checked} onChange={setChecked} />
          ) : (
            <View style={styles.phoneNotice}>
              <Text style={styles.phoneNoticeTitle}>Add your mobile number first</Text>
              <Text style={styles.phoneNoticeText}>We need a valid mobile number in {profileLabel} before you can choose text updates.</Text>
            </View>
          )}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => void dismiss()} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Not now</Text>
            </Pressable>
            {hasValidUsPhoneNumber(phone) ? (
              <Pressable accessibilityRole="button" disabled={!checked || isSaving} onPress={() => void enable()} style={[styles.primaryButton, (!checked || isSaving) && styles.disabledButton]}>
                {isSaving ? <ActivityIndicator color={colors.warmWhite} /> : <Text style={styles.primaryButtonText}>Enable texts</Text>}
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => void openProfile()} style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>Open profile</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', backgroundColor: 'rgba(20, 35, 24, 0.64)', flex: 1, justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 24, borderWidth: 1, maxWidth: 520, padding: 22, width: '100%' },
  eyebrow: { color: colors.brown, fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: colors.forest, fontSize: 25, fontWeight: '900', marginTop: 8 },
  description: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 8 },
  phoneNotice: { backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 13, borderWidth: 1, marginTop: 14, padding: 13 },
  phoneNoticeTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  phoneNoticeText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  secondaryButton: { alignItems: 'center', borderColor: colors.forest, borderRadius: 12, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 50, paddingHorizontal: 12 },
  secondaryButtonText: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  primaryButton: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 12, flex: 1, justifyContent: 'center', minHeight: 50, paddingHorizontal: 12 },
  disabledButton: { opacity: 0.45 },
  primaryButtonText: { color: colors.warmWhite, fontSize: 15, fontWeight: '900' },
});
