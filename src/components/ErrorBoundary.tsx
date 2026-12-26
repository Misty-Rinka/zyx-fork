import React from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { log } from '../data/applog';
import { detectLanguage } from '../i18n/locale';

// Last resort when a screen throws while drawing: instead of a blank app that has to be reinstalled, show a short
// message and a "Try again" button that draws the app from the start. The error goes to the app log (and Sentry on
// release builds) so it is not lost.
interface State {
  failed: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    try {
      log('error', `màn hình vẽ lỗi: ${error?.message ?? error}\n${String(error?.stack ?? '').split('\n').slice(0, 6).join('\n')}`);
    } catch {}
    try {
      if (!__DEV__) {
        const Sentry = require('@sentry/react-native') as typeof import('@sentry/react-native');
        Sentry.captureException(error, { extra: { componentStack: String(info?.componentStack ?? '').slice(0, 2000) } });
      }
    } catch {}
  }

  retry = () => {
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return <ErrorFallback onRetry={this.retry} />;
  }
}

function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  const dark = useColorScheme() === 'dark';
  // No theme context here on purpose: the theme itself may be what failed to load
  let title = 'Something went wrong, try again later';
  let action = 'Try again';
  try {
    // Loaded on demand: ../i18n also pulls in ThemeProvider, and the theme is one of the things that may have failed
    const { makeT } = require('../i18n') as typeof import('../i18n');
    const t = makeT(detectLanguage());
    title = t('community.failed');
    action = t('noti.retry');
  } catch {}
  return (
    <View style={[styles.wrap, { backgroundColor: dark ? '#0B0B0F' : '#F2E7C9' }]}>
      <Text style={[styles.title, { color: dark ? '#F5F5F7' : '#1C1C1E' }]}>{title}</Text>
      <Pressable onPress={onRetry} accessibilityRole="button" style={({ pressed }) => [styles.button, { opacity: pressed ? 0.7 : 1 }]}>
        <Text style={styles.buttonText}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  title: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  button: { marginTop: 20, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 999, backgroundColor: '#3B82F6' },
  buttonText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
});
