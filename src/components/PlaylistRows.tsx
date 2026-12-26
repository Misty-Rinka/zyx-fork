import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './T';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { SmartImage } from './Cover';
import { Tap } from './Tap';

export type PlaylistRowItem = { key: string; title: string; subtitle: string; thumb?: string; onPress: () => void };

// Danh sách playlist dạng hàng: ảnh bìa, tên, số bài (tab Share / Playlist trong hồ sơ)
// Rendered inside a vertical ScrollView (ProfileFeed), so a FlatList would nest virtualised lists — the rows are
// memoised instead, and only re-render when their own item changes
export function PlaylistRows({ items }: { items: PlaylistRowItem[] }) {
  const { theme } = useTheme();
  const { text, textSecondary, surface } = theme.colors;
  return (
    <View style={{ marginTop: 6 }}>
      {items.map((p) => (
        <PlaylistRow key={p.key} item={p} text={text} textSecondary={textSecondary} surface={surface} />
      ))}
    </View>
  );
}

const PlaylistRow = React.memo(function PlaylistRow({
  item: p,
  text,
  textSecondary,
  surface,
}: {
  item: PlaylistRowItem;
  text: string;
  textSecondary: string;
  surface: string;
}) {
  return (
    <Tap kind="row" radius={12} onPress={p.onPress} style={styles.row}>
      {p.thumb ? (
        <SmartImage url={p.thumb} size={180} style={[styles.cover, { backgroundColor: surface }]} />
      ) : (
        <View style={[styles.cover, { backgroundColor: surface, alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="musical-notes" size={24} color={textSecondary} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: text, fontSize: 16, fontWeight: '700' }}>{p.title}</Text>
        <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 13, marginTop: 2 }}>{p.subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={textSecondary} />
    </Tap>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  cover: { width: 60, height: 60, borderRadius: 6 },
});
