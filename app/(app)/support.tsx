import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../../constants/theme';
import { memberUi } from '../../constants/member-ui';
import { prepareImageUpload } from '../../lib/image-upload';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../services/auth-context';

const categories = ['Safety', 'Conduct', 'Listing', 'Review', 'Message', 'Other'] as const;

export default function SupportScreen() {
  const { session } = useAuth();
  const [category, setCategory] = useState<(typeof categories)[number]>('Safety');
  const [details, setDetails] = useState('');
  const [attachments, setAttachments] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const addAttachments = (nextAttachments: ImagePicker.ImagePickerAsset[]) => {
    setAttachments((current) => [...current, ...nextAttachments].slice(0, 5));
  };

  const chooseAttachments = async () => {
    const remaining = 5 - attachments.length;
    if (remaining === 0) {
      Alert.alert('Attachment limit reached', 'You can attach up to five photos or screenshots.');
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo permission needed', 'Allow photo access to attach photos or screenshots to your private report.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      mediaTypes: ['images'],
      quality: 0.8,
      selectionLimit: remaining,
    });
    if (!result.canceled) addAttachments(result.assets);
  };

  const takeAttachment = async () => {
    if (attachments.length === 5) {
      Alert.alert('Attachment limit reached', 'You can attach up to five photos or screenshots.');
      return;
    }

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Camera permission needed', 'Allow camera access to take a photo for your private report.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled) addAttachments(result.assets);
  };

  const submit = async () => {
    if (!session?.user.id || details.trim().length < 10) {
      Alert.alert('Add more detail', 'Please give at least a short description so our team can help.');
      return;
    }
    try {
      setIsSubmitting(true);
      const { data: report, error } = await supabase
        .from('member_reports')
        .insert({ reporter_id: session.user.id, category: category.toLowerCase(), details: details.trim() })
        .select('id')
        .single();
      if (error || !report) throw error ?? new Error('Unable to save report.');
      for (const [index, attachment] of attachments.entries()) {
        const upload = await prepareImageUpload(attachment, {
          maxDimension: 1600,
          compress: 0.78,
          useSourceFileOnWeb: true,
        });
        const path = `${session.user.id}/${report.id}/${Date.now()}-${index}-${Math.random().toString(36).slice(2)}.${upload.extension}`;
        const { error: uploadError } = await supabase.storage
          .from('member-report-attachments')
          .upload(path, upload.arrayBuffer, {
            contentType: upload.contentType,
            upsert: false,
          });
        if (uploadError) throw uploadError;
        const { error: attachmentError } = await supabase
          .from('member_report_attachments')
          .insert({
            report_id: report.id,
            reporter_id: session.user.id,
            storage_path: path,
            sort_order: index,
          });
        if (attachmentError) {
          await supabase.storage.from('member-report-attachments').remove([path]);
          throw attachmentError;
        }
      }
      const { error: notificationError } = await supabase.functions.invoke(
        'notify-app-email',
        { body: { type: 'member_report_created', resourceId: report.id } }
      );
      if (notificationError) {
        console.warn('Private report notification email was not sent:', notificationError.message);
      }
      setDetails('');
      setAttachments([]);
      Alert.alert('Report received', 'Thank you. ROVAH support has been notified and will review this report. If anyone is in immediate danger, contact local emergency services.');
    } catch {
      Alert.alert('Unable to send report', 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, memberUi.pageTitle]}>Help & Support</Text>
        <Text style={[styles.description, memberUi.pageDescription]}>Use Messages for normal trip questions. Submit a private report for safety, conduct, listing, review, or message concerns.</Text>
        <View style={styles.emergency}><Text style={styles.emergencyTitle}>Immediate danger?</Text><Text style={styles.emergencyText}>Call local emergency services first. Do not wait for an in-app response.</Text></View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Submit a report</Text>
          <View style={styles.categoryGrid}>{categories.map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.category, category === item && styles.categorySelected]}><Text style={[styles.categoryText, category === item && styles.categoryTextSelected]}>{item}</Text></Pressable>)}</View>
          <View style={styles.attachmentHeader}>
            <Text style={styles.attachmentTitle}>Photos or screenshots</Text>
            <Text style={styles.attachmentCount}>{attachments.length}/5</Text>
          </View>
          <Text style={styles.attachmentHelp}>Optional. Add up to five images for ROVAH support to review.</Text>
          <View style={styles.attachmentActions}>
            <Pressable accessibilityRole="button" disabled={isSubmitting} onPress={() => void takeAttachment()} style={styles.attachmentButton}><Text style={styles.attachmentButtonText}>Take photo</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={isSubmitting} onPress={() => void chooseAttachments()} style={styles.attachmentButton}><Text style={styles.attachmentButtonText}>Add photos</Text></Pressable>
          </View>
          {attachments.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.attachmentPreviewRow}>
              {attachments.map((attachment, index) => (
                <View key={`${attachment.assetId ?? attachment.uri}-${index}`} style={styles.attachmentPreview}>
                  <Image source={{ uri: attachment.uri }} style={styles.attachmentImage} />
                  <Pressable accessibilityLabel={`Remove attachment ${index + 1}`} accessibilityRole="button" disabled={isSubmitting} onPress={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))} style={styles.removeAttachmentButton}><Text style={styles.removeAttachmentText}>×</Text></Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}
          <TextInput multiline value={details} onChangeText={setDetails} placeholder="Tell us what happened, when it happened, and what site or person is involved." placeholderTextColor="#8A877D" style={styles.input} textAlignVertical="top" />
          <Pressable accessibilityRole="button" disabled={isSubmitting} onPress={() => void submit()} style={[styles.submitButton, isSubmitting && styles.disabled]}>{isSubmitting ? <ActivityIndicator color={colors.warmWhite} /> : <Text style={styles.submitText}>Send private report</Text>}</Pressable>
        </View>
        <View style={styles.section}><Text style={styles.sectionTitle}>Before you visit</Text><Text style={styles.tip}>• Review the site rules and arrival details.</Text><Text style={styles.tip}>• Keep all booking communication inside ROVAH.</Text><Text style={styles.tip}>• Use the exact map link only after your reservation is confirmed.</Text></View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safeArea: { flex: 1, backgroundColor: colors.cream }, container: { padding: 20, paddingBottom: 64 }, backButton: { alignSelf: 'flex-start', marginBottom: 12, minHeight: 44, justifyContent: 'center' }, backText: { color: colors.forest, fontSize: 16, fontWeight: '800' }, title: { color: colors.forest, fontSize: 30, fontWeight: '900', marginTop: 0 }, description: { color: colors.muted, fontSize: 16, lineHeight: 23, marginTop: 10 }, emergency: { backgroundColor: '#FCEDEB', borderColor: '#E9B7B0', borderRadius: 18, borderWidth: 1, marginTop: 20, padding: 16 }, emergencyTitle: { color: colors.red, fontSize: 17, fontWeight: '900' }, emergencyText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 5 }, section: { backgroundColor: colors.warmWhite, borderColor: colors.border, borderRadius: 18, borderWidth: 1, marginTop: 16, padding: 20 }, sectionTitle: { color: colors.forest, fontSize: 18, fontWeight: '900' }, categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }, category: { borderColor: colors.border, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 }, categorySelected: { backgroundColor: colors.forest, borderColor: colors.forest }, categoryText: { color: colors.forest, fontSize: 13, fontWeight: '800' }, categoryTextSelected: { color: colors.warmWhite }, attachmentHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 }, attachmentTitle: { color: colors.forest, fontSize: 15, fontWeight: '900' }, attachmentCount: { color: colors.olive, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '800' }, attachmentHelp: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 }, attachmentActions: { flexDirection: 'row', gap: 10, marginTop: 13 }, attachmentButton: { alignItems: 'center', borderColor: colors.forest, borderRadius: 12, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 48 }, attachmentButtonText: { color: colors.forest, fontSize: 13, fontWeight: '900' }, attachmentPreviewRow: { marginTop: 14 }, attachmentPreview: { height: 94, marginRight: 12, position: 'relative', width: 94 }, attachmentImage: { borderColor: colors.border, borderRadius: 12, borderWidth: 1, height: '100%', width: '100%' }, removeAttachmentButton: { alignItems: 'center', backgroundColor: colors.forest, borderRadius: 13, height: 26, justifyContent: 'center', position: 'absolute', right: -7, top: -7, width: 26 }, removeAttachmentText: { color: colors.warmWhite, fontSize: 19, fontWeight: '800', lineHeight: 21 }, input: { backgroundColor: colors.cream, borderColor: colors.border, borderRadius: 13, borderWidth: 1, color: colors.forest, fontSize: 16, lineHeight: 23, marginTop: 20, minHeight: 190, padding: 15 }, submitButton: { alignItems: 'center', backgroundColor: colors.brown, borderRadius: 13, justifyContent: 'center', marginTop: 18, minHeight: 56 }, submitText: { color: colors.warmWhite, fontSize: 16, fontWeight: '900' }, disabled: { opacity: 0.6 }, tip: { color: colors.muted, fontSize: 14, lineHeight: 22, marginTop: 10 } });
