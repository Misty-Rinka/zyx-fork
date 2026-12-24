// CI: validate expo.extra.forkVersion before a native build, and optionally
// refuse to publish when the matching GitHub tag or release already exists.
//
// Usage:
//   node scripts/ci/check-fork-version.js
//   FORK_RELEASE_MODE=prerelease|stable|draft|validate node scripts/ci/check-fork-version.js
//
// Modes:
//   validate    format + expo.version prefix only
//   prerelease  validate, require -pre.<M>, fail if tag/release exists
//   stable      validate, forbid -pre.<M>, fail if tag/release exists
//   draft       validate, fail if a published release or a bare tag exists;
//               an existing draft of the same version is allowed.
//               Draft lookup needs a token that can see drafts (contents:write).
const fs = require('fs');
const { execFileSync } = require('child_process');

const MODE = process.env.FORK_RELEASE_MODE || 'validate';
const VERSION_RE = /^\d+\.\d+\.\d+-fork\.\d+(-pre\.\d+)?$/;
const ALLOWED_MODES = new Set(['validate', 'prerelease', 'stable', 'draft']);

if (!ALLOWED_MODES.has(MODE)) {
  fail(`未知的 FORK_RELEASE_MODE：${MODE}`);
}

const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const expo = app.expo || {};
const upstream = expo.version;
const forkVersion = expo.extra && expo.extra.forkVersion;

if (!forkVersion) {
  fail('缺少 expo.extra.forkVersion。請依 VERSIONING.md 寫入分叉版本號，不可退回 expo.version。');
}
if (!upstream || !/^\d+\.\d+\.\d+$/.test(upstream)) {
  fail(`expo.version 必須是三段數字上游版本，目前為：${upstream || '(空白)'}`);
}
if (!VERSION_RE.test(forkVersion)) {
  fail(`expo.extra.forkVersion 格式不符：${forkVersion}。應為 <上游版本>-fork.<N> 或 <上游版本>-fork.<N>-pre.<M>。`);
}
if (!forkVersion.startsWith(`${upstream}-fork.`)) {
  fail(`forkVersion ${forkVersion} 的上游前綴必須與 expo.version ${upstream} 一致。`);
}

const isPre = forkVersion.includes('-pre.');
if (MODE === 'prerelease' && !isPre) {
  fail(`預發布需要帶 -pre.<M> 的 forkVersion，目前為 ${forkVersion}。`);
}
if (MODE === 'stable' && isPre) {
  fail(`正式版不可帶 -pre.<M>，目前為 ${forkVersion}。請先改成正式版號再使用 [release]。`);
}

const tag = `v${forkVersion}`;
if (MODE === 'prerelease' || MODE === 'stable' || MODE === 'draft') {
  assertTagAvailable(tag, MODE);
}

if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `fork_version=${forkVersion}\n`);
}
console.log(`分叉版本號檢查通過：${forkVersion}（模式 ${MODE}）`);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(cmd, args) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function tagExists(tagName) {
  try {
    const remote = run('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tagName}`]);
    if (remote) return true;
  } catch (err) {
    fail(`無法查詢遠端標籤 ${tagName}：${err.stderr || err.message}`);
  }
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) return false;
  try {
    run('gh', ['api', `repos/${repo}/git/ref/tags/${tagName}`]);
    return true;
  } catch (err) {
    const text = `${err.stderr || ''} ${err.stdout || ''} ${err.message || ''}`;
    if (/HTTP 404|Not Found|Reference does not exist/i.test(text)) return false;
    fail(`無法查詢 GitHub 標籤 ${tagName}：${text.trim()}`);
  }
}

function readRelease(tagName) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) return null;
  try {
    const raw = run('gh', ['release', 'view', tagName, '--repo', repo, '--json', 'isDraft,tagName']);
    return JSON.parse(raw);
  } catch (err) {
    const text = `${err.stderr || ''} ${err.stdout || ''} ${err.message || ''}`;
    if (/release not found|HTTP 404|Not Found/i.test(text)) return null;
    fail(`無法查詢 GitHub Release ${tagName}：${text.trim()}`);
  }
}

function assertTagAvailable(tagName, mode) {
  const release = readRelease(tagName);
  const hasTag = tagExists(tagName);

  if (mode === 'draft') {
    if (release && !release.isDraft) {
      fail(`標籤 ${tagName} 已有正式或預發布。請先依 VERSIONING.md 遞增 expo.extra.forkVersion。`);
    }
    if (hasTag && !release) {
      fail(`標籤 ${tagName} 已存在，但沒有對應的草稿 Release。請先依 VERSIONING.md 遞增 expo.extra.forkVersion。`);
    }
    return;
  }

  if (release || hasTag) {
    fail(`標籤 ${tagName} 已存在。請先依 VERSIONING.md 遞增 expo.extra.forkVersion。`);
  }
}
