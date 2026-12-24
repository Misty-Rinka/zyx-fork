// CI (nhánh beta): biến app thành "ZYX Beta" — app riêng cài song song với bản ổn định.
// Đổi tên, mã gói (.beta), scheme, icon có nhãn BETA, phiên bản/runtime beta và kênh cập nhật "beta".
const fs = require('fs');
const VERSION = '1.3.0'; // tăng khi beta đổi code native (runtime đi theo số này)
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const e = j.expo;
e.name = 'Zyx Fork Beta';
e.version = VERSION;
e.runtimeVersion = VERSION;
e.scheme = 'zyxfork-beta';
e.icon = './assets/beta/icon.png';
// iOS takes its three looks from ios.icon, so the test app's badge has to be set there too
e.ios.icon = { light: './assets/beta/icon.png', dark: './assets/beta/icon-dark.png', tinted: './assets/app-icons/zxal-tinted.png' };
e.ios.bundleIdentifier = 'com.mistyrinka.zyxfork.beta';
e.android.package = 'com.mistyrinka.zyxfork.beta';
e.android.adaptiveIcon.foregroundImage = './assets/beta/android-icon-foreground.png';
if (e.updates && e.updates.enabled !== false && e.updates.url) {
  e.updates.requestHeaders = e.updates.requestHeaders || {};
  e.updates.requestHeaders['expo-channel-name'] = 'beta';
}
fs.writeFileSync('app.json', JSON.stringify(j, null, 2) + '\n');
console.log(`Zyx Fork Beta ${VERSION} · ${e.ios.bundleIdentifier} · kênh beta`);
