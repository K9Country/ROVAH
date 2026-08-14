import { Component, type ErrorInfo, type ReactNode, useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';

type ClientErrorKind = 'render_error' | 'unhandled_error' | 'unhandled_rejection';

const sentRecently = new Set<string>();

function errorMessage(value: unknown) {
  if (value instanceof Error) return value.message || value.name;
  if (typeof value === 'string') return value;
  return 'Unknown browser error';
}

export function reportClientError(kind: ClientErrorKind, error: unknown) {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || process.env.NODE_ENV !== 'production') return;

  const message = errorMessage(error).replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!message) return;

  const page = window.location.pathname.slice(0, 200) || '/';
  const key = `${kind}:${page}:${message}`;
  if (sentRecently.has(key)) return;
  sentRecently.add(key);

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) return;

  void fetch(`${url}/functions/v1/report-client-error`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, message, page }),
    keepalive: true,
  }).catch(() => {
    // Monitoring must never interrupt the visitor's experience.
  });
}

export function ClientErrorMonitor() {
  useEffect(() => {
    if (Platform.OS !== 'web' || process.env.NODE_ENV !== 'production') return;

    const onError = (event: ErrorEvent) => {
      if (event.error instanceof Error) reportClientError('unhandled_error', event.error);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      reportClientError('unhandled_rejection', event.reason);
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    reportClientError('render_error', error);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <View style={styles.screen}>
        <Text style={styles.title}>ROVAH needs a quick refresh</Text>
        <Text style={styles.copy}>We have been notified. Your account and reservations are still safe.</Text>
        <Pressable style={styles.button} onPress={() => this.setState({ error: null })}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  screen: { alignItems: 'center', backgroundColor: colors.cream, flex: 1, justifyContent: 'center', padding: 28 },
  title: { color: colors.forest, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  copy: { color: colors.forest, fontSize: 16, lineHeight: 23, marginTop: 12, maxWidth: 360, textAlign: 'center' },
  button: { backgroundColor: colors.forest, borderRadius: 999, marginTop: 24, paddingHorizontal: 24, paddingVertical: 13 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
