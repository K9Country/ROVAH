import { Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';

import '../global.css';
 
import { colors } from '../constants/theme';
import { SideBackNavigation } from '../components/side-back-navigation';
import { AppErrorBoundary, ClientErrorMonitor } from '../components/client-error-monitor';
import { AuthProvider, useAuth } from '../services/auth-context';
import { recordAnonymousSiteVisit, recordSiteActivity } from '../lib/site-visit-tracking';

function clickCategory(target: EventTarget | null) {
  if (!(target instanceof Element)) return 'element';

  const interactive = target.closest('a, button, input, select, textarea, [role="button"], [role="link"]');
  if (!interactive) return 'element';
  if (interactive.matches('a, [role="link"]')) return 'link';
  if (interactive.matches('button, [role="button"]')) return 'button';
  if (interactive.matches('input, select, textarea')) return 'form-control';
  return 'element';
}

function SiteActivityMonitor() {
  const pathname = usePathname();

  useEffect(() => {
    void recordSiteActivity('page_view', pathname || '/');
  }, [pathname]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const onClick = (event: MouseEvent) => {
      // Keep analytics privacy-safe: record only the interaction category, not
      // labels, typed text, member names, messages, addresses, or account data.
      void recordSiteActivity('click', window.location.pathname || '/', clickCategory(event.target));
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return null;
}
 
function RootNavigator() {
  const { isLoading } = useAuth();
  const pathname = usePathname();
  const isStaticPublicPage =
    Platform.OS === 'web' &&
    typeof window === 'undefined' &&
    ['/', '/choose-path', '/host-info', '/northville-private-dog-park', '/pricing', '/trust-safety'].includes(pathname);
 
  // Keep the email callback mounted while the authentication provider
  // finishes loading the new session. Returning only a loading view here
  // unmounts the navigator and loses /auth/callback before a new account's
  // role has been created.
  if (isLoading && !isStaticPublicPage && pathname !== '/auth/callback' && pathname !== '/reset-password') {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={colors.forest} />
        <Text style={styles.loadingText}>
          {pathname === '/host-dashboard' ? 'Loading your host dashboard…' : 'Loading ROVAH…'}
        </Text>
      </View>
    );
  }
 
  return (
      <Stack screenOptions={{ gestureEnabled: false, headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="choose-path" />
      <Stack.Screen name="northville-private-dog-park" />
      <Stack.Screen name="host-info" />
      <Stack.Screen name="pricing" />
      <Stack.Screen name="trust-safety" />
      <Stack.Screen name="legal-acceptance" />
      <Stack.Screen name="admin" />
      <Stack.Screen name="admin-sign-in" />
      <Stack.Screen name="auth/callback" />
      <Stack.Screen name="(app)" />
    </Stack>
  );
}
 
export default function RootLayout() {
  useEffect(() => {
    void recordAnonymousSiteVisit();
  }, []);

  return (
    <AppErrorBoundary>
      <View style={styles.appShell}>
        <ClientErrorMonitor />
        <SiteActivityMonitor />
        <AuthProvider>
          <RootNavigator />
          <SideBackNavigation />
        </AuthProvider>
      </View>
    </AppErrorBoundary>
  );
}
 
const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cream,
  },
  loadingText: {
    color: colors.forest,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 14,
  },
  appShell: {
    backgroundColor: '#F6F0E4',
    flex: 1,
  },
});
