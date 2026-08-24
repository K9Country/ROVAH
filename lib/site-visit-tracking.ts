import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { supabase } from './supabase';

const visitorIdStorageKey = 'rovah_anonymous_site_visitor_id_v1';

function createAnonymousVisitorId() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();

  // This is only a non-identifying fallback key for older webviews.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

/**
 * Records at most one anonymous website visit for a browser on a given UTC day.
 * The value is random, remains only in the browser's local storage, and is not
 * connected to the visitor's ROVAH account.
 */
export async function recordAnonymousSiteVisit() {
  if (Platform.OS !== 'web') return;

  let visitorId = await AsyncStorage.getItem(visitorIdStorageKey);
  if (!visitorId) {
    visitorId = createAnonymousVisitorId();
    await AsyncStorage.setItem(visitorIdStorageKey, visitorId);
  }

  const { error } = await supabase.rpc('record_site_visit', {
    p_visitor_id: visitorId,
  });

  if (error) {
    console.warn('Unable to record anonymous site visit:', error.message);
  }
}
