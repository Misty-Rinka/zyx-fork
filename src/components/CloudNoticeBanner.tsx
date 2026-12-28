// A small, friendly, dismissible notice shown when the shared upstream Supabase service is restricted
// (e.g. its egress quota ran out). It never blocks anything: local playback keeps working underneath, and once
// the close button is pressed the notice stays gone (see src/data/cloudNotice.ts).
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './T';
import { Tap } from './Tap';
import { FrostFill } from './kit/FrostFill';
import { glassShadow } from './Glass';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n';
import { useOffline } from '../data/net';
import { dismissCloudRestricted, useCloudRestricted } from '../data/cloudNotice';

export function CloudNoticeBanner() {
  const shown = useCloudRestricted();
  const offline = useOffline();
  const { theme } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  if (!shown) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 41 }]}>
      <View style={[styles.banner, { top: insets.top + (offline ? 46 : 6) }, glassShadow(0.8, theme.colors.glassTint !== 'dark')]}>
        <FrostFill radius={18} wash={0.75} />
        <Ionicons name="cloud-offline-outline" size={18} color={theme.colors.text} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.colors.text, fontSize: 13, fontWeight: '700' }}>{t('cloudNotice.title')}</Text>
          <Text style={{ color: theme.colors.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 2 }}>{t('cloudNotice.body')}</Text>
        </View>
        <Tap kind="row" radius={15} haptic={false} onPress={dismissCloudRestricted} accessibilityLabel={t('cloudNotice.dismiss')} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={18} color={theme.colors.textSecondary} />
        </Tap>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderCurve: 'continuous' },
  close: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
});
