// CI: ghi kênh cập nhật OTA vào app.json trước khi build (bản ổn định [release] → "production", bản thử → giữ "preview").
// This fork ships with Expo OTA disabled, so there is no updates URL or channel header to rewrite.
const fs = require('fs');
const ch = process.argv[2];
if (!ch) throw new Error('thiếu tên kênh');
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const updates = j.expo.updates;
if (!updates || updates.enabled === false || !updates.url) {
  console.log(`OTA updates disabled · skip channel ${ch} · phiên bản ${j.expo.version}`);
  process.exit(0);
}
updates.requestHeaders = updates.requestHeaders || {};
updates.requestHeaders['expo-channel-name'] = ch;
fs.writeFileSync('app.json', JSON.stringify(j, null, 2) + '\n');
console.log(`Kênh cập nhật: ${ch} · phiên bản ${j.expo.version}`);
