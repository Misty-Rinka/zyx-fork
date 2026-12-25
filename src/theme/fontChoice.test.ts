import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { builtinFamily, fontAfterCloudRestore, isFontFileName, migrateRemovedStyle, sanitizeFont } from './fontChoice.ts';

describe('migrateRemovedStyle', () => {
  it('maps a saved or synced Dot theme onto the default Haze style', () => {
    assert.equal(migrateRemovedStyle('dot'), 'haze');
  });
  it('leaves current styles alone', () => {
    assert.equal(migrateRemovedStyle('haze'), 'haze');
    assert.equal(migrateRemovedStyle('material'), 'material');
  });
});

describe('sanitizeFont', () => {
  it('defaults missing or broken values to the system font', () => {
    assert.deepEqual(sanitizeFont(undefined), { kind: 'system', uri: '', name: '' });
    assert.deepEqual(sanitizeFont({ kind: 'nope' }), { kind: 'system', uri: '', name: '' });
  });
  it('keeps a built-in face and drops a leftover custom path', () => {
    assert.deepEqual(sanitizeFont({ kind: 'serif', uri: 'file://x.ttf', name: 'x.ttf' }), { kind: 'serif', uri: '', name: '' });
  });
  it('keeps a custom ttf/otf and rebases its uri', () => {
    const out = sanitizeFont({ kind: 'custom', uri: 'file:///old/Documents/fonts/a.ttf', name: 'Mine.ttf' }, (u) => u.replace('/old/', '/new/'));
    assert.equal(out.kind, 'custom');
    assert.equal(out.uri, 'file:///new/Documents/fonts/a.ttf');
    assert.equal(out.name, 'Mine.ttf');
  });
  it('falls back when a custom choice has no usable file', () => {
    assert.equal(sanitizeFont({ kind: 'custom', uri: '', name: 'Mine.ttf' }).kind, 'system');
    assert.equal(sanitizeFont({ kind: 'custom', uri: 'file://x.woff', name: 'x.woff' }).kind, 'system');
  });
});

describe('builtinFamily', () => {
  it('leaves the system default unset so the platform face is used', () => {
    assert.equal(builtinFamily('system', 'ios'), undefined);
    assert.equal(builtinFamily('system', 'android'), undefined);
  });
  it('picks HarmonyOS Sans, bundled serif, and Papyrus faces', () => {
    assert.equal(builtinFamily('harmony', 'android'), 'HarmonyOSSans');
    assert.equal(builtinFamily('serif', 'ios'), 'ZyxSerif');
    assert.equal(builtinFamily('papyrus', 'ios'), 'Papyrus');
    assert.equal(builtinFamily('papyrus', 'android'), 'ZyxPapyrus');
  });
  it('maps a removed preset onto the system default', () => {
    assert.equal(sanitizeFont({ kind: 'sans' }).kind, 'system');
    assert.equal(sanitizeFont({ kind: 'mono' }).kind, 'system');
    assert.equal(sanitizeFont({ kind: 'rounded' }).kind, 'system');
  });
});

describe('fontAfterCloudRestore', () => {
  const local = { kind: 'serif' as const, uri: '', name: '' };
  it('keeps the local face when an upstream backup has no font', () => {
    assert.deepEqual(fontAfterCloudRestore(local, undefined), local);
  });
  it('keeps the local face when the backup carries a custom file from another phone', () => {
    assert.deepEqual(fontAfterCloudRestore(local, { kind: 'custom', uri: 'file:///other/Documents/fonts/a.ttf', name: 'a.ttf' }), local);
  });
  it('takes a built-in face from the backup', () => {
    assert.deepEqual(fontAfterCloudRestore(local, { kind: 'harmony', uri: '', name: '' }), { kind: 'harmony', uri: '', name: '' });
  });
  it('maps a removed backup face onto the system default', () => {
    assert.deepEqual(fontAfterCloudRestore(local, { kind: 'mono', uri: '', name: '' }), { kind: 'system', uri: '', name: '' });
  });
});

describe('isFontFileName', () => {
  it('accepts ttf and otf only', () => {
    assert.equal(isFontFileName('Hello.TTF'), true);
    assert.equal(isFontFileName('face.otf'), true);
    assert.equal(isFontFileName('face.woff'), false);
  });
});
