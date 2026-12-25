import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  APP_LANGUAGES,
  languageAfterCloudRestore,
  languageForSharedAbout,
  languageFromLocale,
  normalizeLanguage,
} from './language.ts';
import { en, vi } from './strings.ts';
import { es } from './es.ts';
import { fr } from './fr.ts';
import { ja } from './ja.ts';
import { ko } from './ko.ts';
import { ru } from './ru.ts';
import { th } from './th.ts';
import { zhHans } from './zhHans.ts';
import { zhHant } from './zhHant.ts';

const TABLES = { en, vi, zhHans, zhHant, ja, ko, th, ru, fr, es } as const;

function placeholders(value: string) {
  return [...value.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

// Leftover mask tokens from machine translation: XX, XXX, XX0, XX1X, and Cyrillic ХХ.
// en and the existing vi / zh / ja / ko / th tables contain no [XХ]{2,} run.
function hasMtArtifact(value: string) {
  return /[XХ]{2,}/.test(value) || /X\dX/.test(value);
}

function hasRepeatRun(value: string) {
  return /(.)\1{7,}/.test(value) || /(\b\S+\b)(?:\s+\1){2,}/.test(value) || /(.{2,16})\1{4,}/.test(value);
}

function letters(value: string) {
  return (value.match(/\p{L}/gu) ?? []).length;
}

// Legitimate lowercase openers that can precede a capitalised word.
const PREFIX_OK: Record<string, ReadonlySet<string>> = {
  en: new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'for', 'or', 'and', 'by', 'from', 'with']),
  vi: new Set(),
  zhHans: new Set(),
  zhHant: new Set(),
  ja: new Set(),
  ko: new Set(),
  th: new Set(),
  ru: new Set(),
  fr: new Set([
    'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'en', 'et', 'ou',
    'ce', 'cet', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses',
    'nos', 'vos', 'leur', 'leurs', 'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'sous', 'chez', 'vers',
  ]),
  es: new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'en',
    'y', 'o', 'a', 'con', 'por', 'para', 'sin', 'su', 'sus', 'mi', 'tu',
  ]),
};

const BRANDS = ['ColorOS', 'HarmonyOS Sans', 'GitHub', 'YouTube Music', 'Sentry', 'SoundCloud', 'Spotify', 'ZYX'] as const;

// Valid existing Vietnamese copy that omits the ZYX name while English includes it.
const ZYX_OPTIONAL = new Set(['vi qr.needCamera', 'vi import.cut', 'vi import.cutWait']);

function leadingFragment(name: string, value: string) {
  const match = value.match(/^([a-zà-ÿ]{2,})\s+\p{Lu}/u);
  if (!match) return false;
  return !PREFIX_OK[name]?.has(match[1]);
}

function fusedUpperSuffix(value: string) {
  const stripped = value
    .replaceAll('ColorOS', '')
    .replaceAll('HarmonyOS', '')
    .replaceAll('YouTube', '')
    .replaceAll('GitHub', '')
    .replaceAll('SoundCloud', '')
    .replaceAll('iOS', '');
  return /[A-Za-zÀ-ÿ][a-zà-ÿ]+[A-Z]{2,}/.test(stripped);
}

describe('normalizeLanguage', () => {
  it('keeps every supported app language id', () => {
    for (const lang of APP_LANGUAGES) assert.equal(normalizeLanguage(lang), lang);
  });

  it('maps Traditional Chinese tags, including the zh-tw form used in onboarding reports', () => {
    for (const tag of ['zh-Hant', 'zh-TW', 'zh-tw', 'zh_TW', 'zh-HK', 'zh-MO', 'zh-Hant-TW']) {
      assert.equal(normalizeLanguage(tag), 'zh-Hant', tag);
    }
  });

  it('maps Simplified Chinese, Japanese, Korean, Thai, Vietnamese, and English tags', () => {
    assert.equal(normalizeLanguage('zh-CN'), 'zh-Hans');
    assert.equal(normalizeLanguage('zh-Hans'), 'zh-Hans');
    assert.equal(normalizeLanguage('ja-JP'), 'ja');
    assert.equal(normalizeLanguage('ko-KR'), 'ko');
    assert.equal(normalizeLanguage('th-TH'), 'th');
    assert.equal(normalizeLanguage('vi-VN'), 'vi');
    assert.equal(normalizeLanguage('en-US'), 'en');
    assert.equal(normalizeLanguage('ru-RU'), 'ru');
    assert.equal(normalizeLanguage('fr-FR'), 'fr');
    assert.equal(normalizeLanguage('es-MX'), 'es');
  });

  it('returns null for empty or unknown values instead of inventing English', () => {
    assert.equal(normalizeLanguage(null), null);
    assert.equal(normalizeLanguage(''), null);
    assert.equal(normalizeLanguage('de-DE'), null);
    assert.equal(normalizeLanguage(1), null);
  });
});

describe('languageFromLocale', () => {
  it('prefers Traditional Chinese for Taiwan, Hong Kong, and Macau', () => {
    assert.equal(languageFromLocale('zh-TW'), 'zh-Hant');
    assert.equal(languageFromLocale('zh-HK'), 'zh-Hant');
    assert.equal(languageFromLocale('zh-MO'), 'zh-Hant');
  });
});

describe('languageAfterCloudRestore', () => {
  it('keeps an onboarding Traditional Chinese choice when the shared backup is English', () => {
    assert.equal(languageAfterCloudRestore('zh-Hant', 'en'), 'zh-Hant');
    assert.equal(languageAfterCloudRestore('zh-tw', 'en'), 'zh-Hant');
  });

  it('keeps every fork locale when the cloud profile is English, Vietnamese, or missing', () => {
    for (const lang of APP_LANGUAGES) {
      assert.equal(languageAfterCloudRestore(lang, 'en'), lang);
      assert.equal(languageAfterCloudRestore(lang, 'vi'), lang);
      assert.equal(languageAfterCloudRestore(lang, null), lang);
      assert.equal(languageAfterCloudRestore(lang, 'zh-TW'), lang);
    }
  });

  it('uses a normalized cloud language only when this phone has no local choice', () => {
    assert.equal(languageAfterCloudRestore(null, 'vi'), 'vi');
    assert.equal(languageAfterCloudRestore('', 'zh-TW'), 'zh-Hant');
    assert.equal(languageAfterCloudRestore(undefined, 'ja-JP'), 'ja');
    assert.equal(languageAfterCloudRestore('nope', 'en'), 'en');
  });

  it('does not treat a missing local choice as English, so a cloud Vietnamese profile can apply', () => {
    assert.equal(languageAfterCloudRestore(null, 'en'), 'en');
    assert.equal(languageAfterCloudRestore(null, 'vi'), 'vi');
    assert.notEqual(languageAfterCloudRestore(null, 'vi'), languageAfterCloudRestore('en', 'vi'));
  });
});

describe('languageForSharedAbout', () => {
  it('sends only the upstream en/vi pair to the shared set_about function', () => {
    assert.equal(languageForSharedAbout('en'), 'en');
    assert.equal(languageForSharedAbout('vi'), 'vi');
    assert.equal(languageForSharedAbout('zh-Hant'), null);
    assert.equal(languageForSharedAbout('zh-tw'), null);
    assert.equal(languageForSharedAbout('ja'), null);
    assert.equal(languageForSharedAbout('ko'), null);
    assert.equal(languageForSharedAbout('th'), null);
    assert.equal(languageForSharedAbout('zh-Hans'), null);
    assert.equal(languageForSharedAbout('ru'), null);
    assert.equal(languageForSharedAbout('fr'), null);
    assert.equal(languageForSharedAbout('es'), null);
  });
});

describe('locale tables', () => {
  const keys = Object.keys(en) as (keyof typeof en)[];

  it('keeps every locale on the same keys as English', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      assert.deepEqual(Object.keys(table).sort(), [...keys].sort(), name);
    }
  });

  it('keeps every {var} placeholder name and count identical to English', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      if (name === 'en') continue;
      for (const key of keys) {
        assert.deepEqual(placeholders(table[key]), placeholders(en[key]), `${name} ${key}`);
      }
    }
  });

  it('rejects leftover machine-translation placeholder artifacts', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      for (const key of keys) {
        assert.equal(hasMtArtifact(table[key]), false, `${name} ${key}: ${table[key]}`);
      }
    }
  });

  it('rejects hallucinated length blowups and long repeated runs', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      if (name === 'en') continue;
      for (const key of keys) {
        const source = en[key];
        const value = table[key];
        const limit = Math.max(source.length * 3, source.length + 80);
        assert.ok(value.length <= limit, `${name} ${key} length ${value.length} > ${limit}`);
        assert.equal(hasRepeatRun(value) && !hasRepeatRun(source), false, `${name} ${key}: ${value.slice(0, 80)}`);
      }
    }
  });

  it('rejects punctuation-only labels where English has a real word', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      if (name === 'en') continue;
      for (const key of keys) {
        if (letters(en[key]) < 2) continue;
        assert.ok(letters(table[key]) >= 1, `${name} ${key}: ${table[key]}`);
      }
    }
  });

  it('rejects leftover translation fragments and fused uppercase suffixes', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      for (const key of keys) {
        const value = table[key];
        assert.equal(leadingFragment(name, value), false, `${name} ${key}: ${value}`);
        assert.equal(fusedUpperSuffix(value), false, `${name} ${key}: ${value}`);
      }
    }
  });

  it('rejects literal backslash-n instead of a real newline', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      for (const key of keys) {
        assert.equal(table[key].includes('\\n'), false, `${name} ${key}: ${JSON.stringify(table[key])}`);
      }
    }
  });

  it('keeps ColorOS and other product names untranslated', () => {
    for (const [name, table] of Object.entries(TABLES)) {
      for (const key of keys) {
        for (const brand of BRANDS) {
          if (!en[key].includes(brand)) continue;
          if (brand === 'ZYX' && ZYX_OPTIONAL.has(`${name} ${key}`)) continue;
          assert.ok(table[key].includes(brand), `${name} ${key} missing ${brand}: ${table[key]}`);
        }
        assert.equal(table[key].includes('CouleurOS'), false, `${name} ${key}: ${table[key]}`);
        assert.equal(table[key].includes('Сентри'), false, `${name} ${key}: ${table[key]}`);
      }
    }
  });
});
