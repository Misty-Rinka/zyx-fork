import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  APP_LANGUAGES,
  languageAfterCloudRestore,
  languageForSharedAbout,
  languageFromLocale,
  normalizeLanguage,
} from './language.ts';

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
