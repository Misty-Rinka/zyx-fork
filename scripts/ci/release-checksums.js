// CI: SHA-256 checksums for GitHub Release binaries.
// Writes SHA256SUMS.txt and a Traditional Chinese notes file that appends the hashes
// to the committed RELEASE_NOTES.md without changing that file in git.
//
// Usage:
//   node scripts/ci/release-checksums.js \
//     --notes src/RELEASE_NOTES.md \
//     --out-notes /tmp/zyx-release-notes.md \
//     --sums out/SHA256SUMS.txt \
//     out/Zyx-arm64-v8a.apk out/Zyx-unsigned.ipa
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function formatSums(files) {
  return files.map((file) => `${sha256File(file)}  ${path.basename(file)}`).join('\n') + '\n';
}

function shaBlock(sumsText) {
  return [
    '',
    '## SHA-256 校驗碼',
    '',
    '下載後請核對下列校驗碼，確認安裝檔完整、未被竄改。',
    '',
    '```',
    sumsText.trimEnd(),
    '```',
    '',
    '也可以下載 `SHA256SUMS.txt`，在電腦上於同一資料夾執行 `sha256sum -c SHA256SUMS.txt`。',
    '',
  ].join('\n');
}

function combineNotes(notes, sumsText) {
  const body = notes.replace(/\s*$/, '');
  return `${body}\n${shaBlock(sumsText)}`;
}

function parseArgs(argv) {
  const out = { notes: null, notesText: null, outNotes: null, sums: null, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--notes') out.notes = argv[++i];
    else if (arg === '--notes-text') out.notesText = argv[++i];
    else if (arg === '--out-notes') out.outNotes = argv[++i];
    else if (arg === '--sums') out.sums = argv[++i];
    else if (arg.startsWith('-')) throw new Error(`未知參數：${arg}`);
    else out.files.push(arg);
  }
  return out;
}

function writeChecksums({ notes, notesText, outNotes, sums, files }) {
  if (!files.length) throw new Error('需要至少一個發行檔');
  for (const file of files) {
    if (!fs.existsSync(file)) throw new Error(`找不到發行檔：${file}`);
  }
  const sumsText = formatSums(files);
  if (sums) {
    fs.mkdirSync(path.dirname(path.resolve(sums)), { recursive: true });
    fs.writeFileSync(sums, sumsText);
  }
  let combined = null;
  if (outNotes) {
    const source = notesText != null ? notesText : fs.readFileSync(notes, 'utf8');
    combined = combineNotes(source, sumsText);
    fs.writeFileSync(outNotes, combined);
  }
  return { sumsText, combined };
}

function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (!args.sums) throw new Error('缺少 --sums');
  if (args.outNotes && args.notes == null && args.notesText == null) {
    throw new Error('產生說明文字時需要 --notes 或 --notes-text');
  }
  const result = writeChecksums(args);
  process.stdout.write(result.sumsText);
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}

module.exports = {
  sha256File,
  formatSums,
  shaBlock,
  combineNotes,
  parseArgs,
  writeChecksums,
};
