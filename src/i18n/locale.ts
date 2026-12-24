import { I18nManager, NativeModules, Platform } from 'react-native';
import type { Language } from './strings';

// BCP 47 tags used for dates, numbers and country names
export function localeTag(lang: Language): string {
  if (lang === 'vi') return 'vi-VN';
  if (lang === 'zh-Hans') return 'zh-CN';
  if (lang === 'zh-Hant') return 'zh-TW';
  if (lang === 'ja') return 'ja-JP';
  if (lang === 'ko') return 'ko-KR';
  if (lang === 'th') return 'th-TH';
  return 'en-US';
}

export function isChinese(lang: Language): boolean {
  return lang === 'zh-Hans' || lang === 'zh-Hant';
}

// Map a system locale onto one of the app languages.
// zh-Hans / zh-CN / zh-SG → Simplified; zh-Hant / zh-TW / zh-HK / zh-MO → Traditional.
export function languageFromLocale(raw: string | undefined | null): Language | null {
  if (!raw) return null;
  const loc = raw.trim().replace(/_/g, '-');
  if (!loc) return null;
  const lower = loc.toLowerCase();
  if (lower === 'vi' || lower.startsWith('vi-')) return 'vi';
  if (lower === 'ja' || lower.startsWith('ja-')) return 'ja';
  if (lower === 'ko' || lower.startsWith('ko-')) return 'ko';
  if (lower === 'th' || lower.startsWith('th-')) return 'th';
  if (lower === 'zh' || lower.startsWith('zh-')) {
    const parts = lower.split('-');
    const script = parts.find((p) => p === 'hans' || p === 'hant');
    const region = parts.find((p) => p.length === 2 && p !== 'zh');
    if (script === 'hant' || region === 'tw' || region === 'hk' || region === 'mo') return 'zh-Hant';
    return 'zh-Hans';
  }
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  return null;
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
