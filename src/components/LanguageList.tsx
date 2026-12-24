import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './T';
import { useTheme } from '../theme/ThemeProvider';
import { LANGUAGES, useT, type Language } from '../i18n';
import { hapticTick } from './haptics';
import { FrostFill } from './kit/FrostFill';
import { popMode } from '../theme/pop';
import { skinMode } from '../theme/skin';

// Grouped language card: flag, native name, localized name in the current UI language, radio on the right.
export function LanguageList({ value, onSelect }: { value: Language; onSelect: (lang: Language) => void }) {
  const { theme } = useTheme();
  const t = useT();
  const pop = theme.style === 'pop';
  const { text, textSecondary, accent, border, surface } = theme.colors;
  return (
    <View
      accessibilityRole="radiogroup"
      style={[
        styles.card,
        pop
          ? { backgroundColor: popMode.fill, borderWidth: popMode.line, borderColor: popMode.ink }
          : { backgroundColor: surface, borderWidth: StyleSheet.hairlineWidth, borderColor: border },
        skinMode.id === 'material' && { borderRadius: 16 },
      ]}
    >
      {!pop && skinMode.id !== 'material' ? <FrostFill radius={20} /> : null}
      {LANGUAGES.map((lang, i) => {
        const on = value === lang.id;
        return (
          <Pressable
            key={lang.id}
            onPress={() => {
              if (on) return;
              hapticTick();
              onSelect(lang.id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${lang.native}, ${t(lang.nameKey)}`}
            style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: pop ? popMode.ink : border }, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.flag}>{lang.flag}</Text>
            <View style={styles.copy}>
              <Text numberOfLines={1} style={{ color: text, fontSize: 17, fontWeight: '600' }}>
                {lang.native}
              </Text>
              <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 13, marginTop: 2 }}>
                {t(lang.nameKey)}
              </Text>
            </View>
            <View style={[styles.radio, { borderColor: on ? accent : textSecondary }]}>
              {on ? <View style={[styles.radioOn, { backgroundColor: accent }]} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden' },
  row: { minHeight: 64, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 14 },
  flag: { fontSize: 28, width: 36, textAlign: 'center' },
  copy: { flex: 1, minWidth: 0 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioOn: { width: 12, height: 12, borderRadius: 6 },
});
