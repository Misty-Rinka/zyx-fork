import React from 'react';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { useContentInsets } from '../components/FloatingDock';
import { useT } from '../i18n';
import { PageHeader } from '../components/SettingsUI';
import { LanguageList } from '../components/LanguageList';

// Settings / account drawer → Language: the grouped list from the language picker mock
export function LanguageScreen() {
  const { theme, setLanguage } = useTheme();
  const t = useT();
  const pad = useContentInsets();
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + pad.endPadding, paddingHorizontal: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }}
      >
        <PageHeader title={t('settings.language')} />
        <View style={{ marginTop: 18 }}>
          <LanguageList value={theme.language} onSelect={setLanguage} />
        </View>
      </ScrollView>
    </View>
  );
}
