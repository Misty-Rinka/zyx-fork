const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, it } = require('node:test');
const { sha256File, formatSums, combineNotes, writeChecksums } = require('./release-checksums');

describe('release-checksums', () => {
  it('writes sha256sum-compatible lines and a Traditional Chinese notes block', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-sha-'));
    const apk = path.join(dir, 'Zyx-arm64-v8a.apk');
    const ipa = path.join(dir, 'Zyx-unsigned.ipa');
    fs.writeFileSync(apk, 'apk-bytes');
    fs.writeFileSync(ipa, 'ipa-bytes');
    const notes = path.join(dir, 'RELEASE_NOTES.md');
    fs.writeFileSync(notes, '# Zyx Fork\n\n安裝說明\n');
    const sums = path.join(dir, 'SHA256SUMS.txt');
    const outNotes = path.join(dir, 'notes-with-sha.md');

    const result = writeChecksums({
      notes,
      outNotes,
      sums,
      files: [apk, ipa],
    });

    const expected = `${sha256File(apk)}  Zyx-arm64-v8a.apk\n${sha256File(ipa)}  Zyx-unsigned.ipa\n`;
    assert.equal(result.sumsText, expected);
    assert.equal(fs.readFileSync(sums, 'utf8'), expected);
    assert.equal(fs.readFileSync(notes, 'utf8'), '# Zyx Fork\n\n安裝說明\n');
    const combined = fs.readFileSync(outNotes, 'utf8');
    assert.match(combined, /^# Zyx Fork/m);
    assert.match(combined, /## SHA-256 校驗碼/);
    assert.match(combined, new RegExp(sha256File(apk)));
    assert.match(combined, /sha256sum -c SHA256SUMS\.txt/);
    assert.equal(combined, combineNotes('# Zyx Fork\n\n安裝說明\n', expected));
    assert.equal(formatSums([apk, ipa]), expected);
  });
});
