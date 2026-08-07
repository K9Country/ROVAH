import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../constants/theme';

const privacyUrl = 'https://rovah.dog/sms-privacy.html';
const termsUrl = 'https://rovah.dog/legal/terms-of-service';
const evidenceImageUrl = 'https://rovah.dog/sms-consent-evidence.png';

export default function SmsConsentEvidenceScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>ROVAH · A2P 10DLC CONSENT EVIDENCE</Text>
        <Text style={styles.title}>Text message opt-in</Text>
        <Text style={styles.intro}>This public page documents the exact consent control shown to signed-in ROVAH members in Parent Profile and Host Profile. The control is optional and unchecked by default.</Text>

        <View style={styles.evidenceCard}>
          <Text style={styles.evidenceLabel}>PROFILE · PHONE NUMBER</Text>
          <View style={styles.phoneField}><Text style={styles.phoneLabel}>Phone number</Text><Text style={styles.phonePlaceholder}>248-555-1234</Text></View>
          <View style={styles.consentRow}>
            <View accessibilityLabel="Unchecked text-message consent checkbox" style={styles.checkbox} />
            <View style={styles.consentCopy}>
              <Text style={styles.consentTitle}>Text message updates (optional)</Text>
              <Text style={styles.consentText}>I agree to receive ROVAH text messages about reservations, account updates, and messages. Consent is not required to use ROVAH. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help.</Text>
            </View>
          </View>
          <Text style={styles.legal}>By selecting this option, users also acknowledge the <Text accessibilityRole="link" onPress={() => void Linking.openURL(privacyUrl)} style={styles.link}>ROVAH Privacy Policy</Text> and <Text accessibilityRole="link" onPress={() => void Linking.openURL(termsUrl)} style={styles.link}>Terms of Service</Text>.</Text>
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.detailsTitle}>Consent workflow</Text>
          <Text style={styles.detailsText}>A signed-in member enters a mobile number, actively selects the unchecked control above, and saves their profile. ROVAH records the consent choice, phone number, date, and source. Text messages are limited to reservation, account, and message updates. Members can opt out at any time by replying STOP or turning off text-message updates.</Text>
          <Text style={styles.detailsText}>No keyword, paper, verbal, QR-code, or other SMS opt-in path is used.</Text>
        </View>

        <View style={styles.linksCard}>
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(evidenceImageUrl)} style={styles.publicLink}>Downloadable opt-in evidence image (PNG)</Text>
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(privacyUrl)} style={styles.publicLink}>Privacy Policy</Text>
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(termsUrl)} style={styles.publicLink}>Terms of Service</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.cream },
  container: { padding: 20, paddingBottom: 44 },
  eyebrow: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: colors.forest, fontSize: 32, fontWeight: '900', marginTop: 10 },
  intro: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 10 },
  evidenceCard: { backgroundColor: colors.warmWhite, borderColor: colors.brown, borderRadius: 18, borderWidth: 2, marginTop: 22, padding: 16 },
  evidenceLabel: { color: colors.brown, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  phoneField: { borderColor: colors.border, borderRadius: 10, borderWidth: 1, marginTop: 14, padding: 12 },
  phoneLabel: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  phonePlaceholder: { color: colors.muted, fontSize: 15, marginTop: 4 },
  consentRow: { alignItems: 'flex-start', flexDirection: 'row', marginTop: 16 },
  checkbox: { borderColor: colors.forest, borderRadius: 6, borderWidth: 1, height: 22, marginRight: 10, marginTop: 2, width: 22 },
  consentCopy: { flex: 1 },
  consentTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  consentText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  legal: { color: colors.muted, fontSize: 11, lineHeight: 16, marginLeft: 32, marginTop: 8 },
  link: { color: colors.brown, fontWeight: '900', textDecorationLine: 'underline' },
  detailsCard: { backgroundColor: '#E6EFE0', borderRadius: 16, marginTop: 18, padding: 16 },
  detailsTitle: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  detailsText: { color: colors.forest, fontSize: 14, lineHeight: 21, marginTop: 8 },
  linksCard: { alignItems: 'flex-start', backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 16, borderWidth: 1, marginTop: 18, padding: 16 },
  publicLink: { color: colors.brown, fontSize: 14, fontWeight: '900', marginVertical: 5, textDecorationLine: 'underline' },
});
