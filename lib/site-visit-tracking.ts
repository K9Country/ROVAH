import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { supabase } from './supabase';

const visitorIdStorageKey = 'rovah_anonymous_site_visitor_id_v1';

type SiteActivityEvent = 'page_view' | 'click';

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

  const visitorId = await getAnonymousVisitorId();

  const { error } = await supabase.rpc('record_site_visit', {
    p_visitor_id: visitorId,
  });

  if (error) {
    console.warn('Unable to record anonymous site visit:', error.message);
  }
}

async function getAnonymousVisitorId() {
  let visitorId = await AsyncStorage.getItem(visitorIdStorageKey);
  if (!visitorId) {
    visitorId = createAnonymousVisitorId();
    await AsyncStorage.setItem(visitorIdStorageKey, visitorId);
  }

  return visitorId;
}

/**
 * Records aggregate website activity without associating it with a ROVAH
 * account. `interaction` is a safe category such as "button" or "link"—never
 * visitor-entered text, messages, names, or addresses.
 */
export async function recordSiteActivity(eventType: SiteActivityEvent, page: string, interaction?: string) {
  if (Platform.OS !== 'web') return;

  const visitorId = await getAnonymousVisitorId();
  const { error } = await supabase.rpc('record_site_activity', {
    p_event_type: eventType,
    p_interaction: interaction ?? null,
    p_page: page.slice(0, 200),
    p_visitor_id: visitorId,
  });

  if (error) {
    console.warn('Unable to record anonymous site activity:', error.message);
  }
}
