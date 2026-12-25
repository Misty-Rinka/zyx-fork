import type { Language } from './strings';

export const APP_LANGUAGES = ['en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'th', 'ru', 'fr', 'es'] as const;

export function isAppLanguage(v: unknown): v is Language {
  return typeof v === 'string' && (APP_LANGUAGES as readonly string[]).includes(v);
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
  if (lower === 'ru' || lower.startsWith('ru-')) return 'ru';
  if (lower === 'fr' || lower.startsWith('fr-')) return 'fr';
  if (lower === 'es' || lower.startsWith('es-')) return 'es';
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

// Accept both app ids (`zh-Hant`) and tags a phone, backup, or older save might store (`zh-TW`, `zh_tw`).
export function normalizeLanguage(raw: unknown): Language | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isAppLanguage(trimmed)) return trimmed;
  return languageFromLocale(trimmed);
}

// Cloud / upstream Zyx backups only ever stored `en` or `vi`. Pass the local language only when
// this phone has already stored or chosen one; otherwise the cloud value can apply.
export function languageAfterCloudRestore(local: unknown, cloud: unknown): Language | null {
  return normalizeLanguage(local) ?? normalizeLanguage(cloud);
}

// Shared `set_about` still accepts only the upstream pair. Fork locales stay on the phone.
export function languageForSharedAbout(language: unknown): 'en' | 'vi' | null {
  const lang = normalizeLanguage(language);
  return lang === 'en' || lang === 'vi' ? lang : null;
}
