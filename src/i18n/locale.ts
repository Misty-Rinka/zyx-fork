import { I18nManager, NativeModules, Platform } from 'react-native';
import type { Language } from './strings';
import { languageFromLocale } from './language';

export { languageFromLocale } from './language';

// BCP 47 tags used for dates, numbers and country names
export function localeTag(lang: Language): string {
  if (lang === 'vi') return 'vi-VN';
  if (lang === 'zh-Hans') return 'zh-CN';
  if (lang === 'zh-Hant') return 'zh-TW';
  if (lang === 'ja') return 'ja-JP';
  if (lang === 'ko') return 'ko-KR';
  if (lang === 'th') return 'th-TH';
  if (lang === 'ru') return 'ru-RU';
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'es') return 'es-ES';
  return 'en-GB';
}

export function isChinese(lang: Language): boolean {
  return lang === 'zh-Hans' || lang === 'zh-Hant';
}

function deviceLocales(): string[] {
  const out: string[] = [];
  const push = (v: string | undefined) => {
    if (v && !out.includes(v)) out.push(v);
  };
  // iOS: AppleLanguages[0] is the preferred UI language. AppleLocale is the region/format locale,
  // so a Traditional Chinese phone with a US region would otherwise look like English.
  try {
    if (Platform.OS === 'ios') {
      const settings = NativeModules.SettingsManager?.settings as { AppleLanguages?: string[]; AppleLocale?: string } | undefined;
      push(settings?.AppleLanguages?.[0]);
    }
  } catch {}
  try {
    push(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {}
  try {
    if (Platform.OS === 'ios') push(NativeModules.SettingsManager?.settings?.AppleLocale);
  } catch {}
  try {
    push((I18nManager.getConstants() as { localeIdentifier?: string }).localeIdentifier);
  } catch {}
  return out;
}

// First matching phone language, otherwise English (the app default)
export function detectLanguage(): Language {
  for (const loc of deviceLocales()) {
    const lang = languageFromLocale(loc);
    if (lang) return lang;
  }
  return 'en';
}
