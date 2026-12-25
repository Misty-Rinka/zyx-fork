import React, { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, View } from 'react-native';
import { Text } from '../components/T';
import { useTheme } from '../theme/ThemeProvider';
import { useContentInsets } from '../components/FloatingDock';
import { useT } from '../i18n';
import { Group, GROUP_COLORS, PageHeader, Row } from '../components/SettingsUI';
import { copyIntoApp, deleteAppFile } from '../data/files';
import { builtinFamily, isFontFileName, type FontKind } from '../theme/fontChoice';
import { loadPresetFace } from '../theme/fonts';
import { showToast } from '../components/toastBridge';
import { requireOptionalNativeModule } from 'expo-modules-core';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';

const hasFiles = !!requireOptionalNativeModule('ExpoDocumentPicker');

const BUILTIN: { kind: FontKind; title: 'font.system' | 'font.harmony' | 'font.serif' | 'font.papyrus'; hint: 'font.systemHint' | 'font.harmonyHint' | 'font.serifHint' | 'font.papyrusHint' }[] = [
  { kind: 'system', title: 'font.system', hint: 'font.systemHint' },
  { kind: 'harmony', title: 'font.harmony', hint: 'font.harmonyHint' },
  { kind: 'serif', title: 'font.serif', hint: 'font.serifHint' },
  { kind: 'papyrus', title: 'font.papyrus', hint: 'font.papyrusHint' },
];

export function FontScreen() {
  const { theme, setFont } = useTheme();
  const t = useT();
  const pad = useContentInsets();
  const font = theme.font;
  const [busy, setBusy] = useState(false);
  const { text, textSecondary, accent, border, surface } = theme.colors;

  const pickBuiltIn = (kind: FontKind) => {
    if (font.kind === kind) return;
    void setFont({ kind, uri: '', name: '' });
  };

  const importFile = async () => {
    if (!hasFiles || busy) return;
    setBusy(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['font/ttf', 'font/otf', 'application/x-font-ttf', 'application/x-font-otf', 'application/vnd.ms-opentype', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const label = asset.name || asset.uri.split('/').pop() || '';
      if (!isFontFileName(label) && !isFontFileName(asset.uri)) {
        showToast('font.badFile');
        return;
      }
      const uri = await copyIntoApp(asset.uri, 'fonts', 'user');
      const ok = await setFont({ kind: 'custom', uri, name: label || 'font.ttf' });
      if (!ok) {
        deleteAppFile(uri);
        showToast('font.failed');
        return;
      }
      if (font.kind === 'custom' && font.uri && font.uri !== uri) deleteAppFile(font.uri);
    } catch {
      showToast('font.failed');
    } finally {
      setBusy(false);
    }
  };

  const removeCustom = () => {
    if (font.uri) deleteAppFile(font.uri);
    void setFont({ kind: 'system', uri: '', name: '' });
  };

  const previewFamily = font.kind === 'custom' ? undefined : builtinFamily(font.kind, Platform.OS);
  React.useEffect(() => {
    if (previewFamily) void loadPresetFace(previewFamily);
  }, [previewFamily]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + pad.endPadding, paddingHorizontal: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }}
      >
        <PageHeader title={t('font.title')} />

        <View style={{ marginTop: 18, padding: 16, borderRadius: 20, borderCurve: 'continuous', backgroundColor: surface, borderWidth: 0.5, borderColor: border }}>
          <Text style={{ color: textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 8 }}>{t('font.preview')}</Text>
          <Text style={{ color: text, fontSize: 22, fontWeight: '700', ...(previewFamily ? { fontFamily: previewFamily } : null) }}>{t('font.sample')}</Text>
          <Text style={{ color: textSecondary, fontSize: 15, marginTop: 6, ...(previewFamily ? { fontFamily: previewFamily } : null) }}>{t('font.sampleSub')}</Text>
        </View>

        <Group label={t('font.builtIn')} color={GROUP_COLORS.yellow}>
          {BUILTIN.map((row, i) => {
            const on = font.kind === row.kind;
            return (
              <Row
                key={row.kind}
                first={i === 0}
                title={t(row.title)}
                hint={t(row.hint)}
                onPress={() => pickBuiltIn(row.kind)}
                right={on ? <Ionicons name="checkmark-circle" size={22} color={accent} /> : <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: textSecondary }} />}
              />
            );
          })}
        </Group>

        <Group label={t('font.custom')} color={GROUP_COLORS.sky}>
          <Row
            first
            title={font.kind === 'custom' ? font.name || t('font.custom') : t('font.import')}
            hint={font.kind === 'custom' ? t('font.customHint') : t('font.importHint')}
            onPress={hasFiles ? importFile : undefined}
            right={busy ? <ActivityIndicator /> : <Ionicons name="document-outline" size={20} color={textSecondary} />}
          />
          {font.kind === 'custom' ? (
            <Row title={t('font.remove')} hint={t('font.removeHint')} onPress={removeCustom} right={<Ionicons name="trash-outline" size={20} color="#E5484D" />} />
          ) : null}
        </Group>

        {!hasFiles ? (
          <Text style={{ color: textSecondary, fontSize: 13, marginTop: 12, lineHeight: 18 }}>{t('font.noPicker')}</Text>
        ) : (
          <Text style={{ color: textSecondary, fontSize: 13, marginTop: 12, lineHeight: 18 }}>{t('font.note')}</Text>
        )}
        {font.kind === 'harmony' ? (
          <Text style={{ color: textSecondary, fontSize: 12, marginTop: 8, lineHeight: 17 }}>{t('font.harmonyNotice')}</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}
