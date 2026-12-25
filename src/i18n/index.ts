import { useMemo } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { en, Language, StringKey, vi } from './strings';
import { zhHans } from './zhHans';
import { zhHant } from './zhHant';
import { ja } from './ja';
import { ko } from './ko';
import { th } from './th';
import { ru } from './ru';
import { fr } from './fr';
import { es } from './es';

export type { Language, StringKey } from './strings';
export { LANGUAGES } from './strings';
export { detectLanguage, isChinese, languageFromLocale, localeTag } from './locale';
export { languageAfterCloudRestore, languageForSharedAbout, normalizeLanguage } from './language';

const TABLES: Record<Language, Record<StringKey, string>> = { vi, en, 'zh-Hans': zhHans, 'zh-Hant': zhHant, ja, ko, th, ru, fr, es };

export type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

export function makeT(lang: Language): Translate {
  const table = TABLES[lang] ?? en;
  return (key, vars) => {
    let s = table[key] ?? en[key] ?? key;
    if (vars) for (const k of Object.keys(vars)) s = s.split(`{${k}}`).join(String(vars[k]));
    return s;
  };
}

// Dùng trong màn hình: const t = useT(); t('home.seeAll')
export function useT(): Translate {
  const { theme } = useTheme();
  return useMemo(() => makeT(theme.language), [theme.language]);
}
