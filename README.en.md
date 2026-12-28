<p align="center">[繁體中文](./README.md) | English</p>

<div align="center">

<img src="assets/icon.png" width="128" alt="Zyx Fork app icon" />

# Zyx Fork

**An iPhone and Android music player fork based on the original [Zyx](https://github.com/henrywizzrd/zyx).**  
It keeps the original player, dynamic themes, and offline listening, and adds a multilingual interface, custom fonts, and a separate install identity that can sit next to the original app.

[![Download](https://img.shields.io/github/v/release/Misty-Rinka/zyx-fork?include_prereleases&label=Download&style=for-the-badge&color=8B5A2B)](https://github.com/Misty-Rinka/zyx-fork/releases)
![Platforms](https://img.shields.io/badge/iOS%20%7C%20Android-1f1f1f?style=for-the-badge)
[![License: MIT](https://img.shields.io/badge/License-MIT-3d3d3d?style=for-the-badge)](LICENSE)

</div>

<p align="center">
  <img src="docs/screenshots/portrait.png" width="100%" alt="Original Zyx library, vinyl player, and synced lyrics" />
</p>
<p align="center">
  <img src="docs/screenshots/landscape-player.png" width="80%" alt="Landscape vinyl player and synced lyrics" />
</p>
<p align="center">
  <img src="docs/screenshots/landscape-home.png" width="49%" alt="Landscape home screen with a vertical dock" />
  <img src="docs/screenshots/landscape-lyrics.png" width="49%" alt="Landscape Pop player and synced lyrics" />
</p>

Original project: [henrywizzrd/zyx](https://github.com/henrywizzrd/zyx). This repository is an independently maintained fork. Download installers from [Zyx Fork Releases](https://github.com/Misty-Rinka/zyx-fork/releases).

---

## Upstream Zyx main features

Original Zyx is a music player for iPhone and Android that puts the look and the listening experience first. This fork is still based on upstream `v1.5.0`, so the following capabilities remain:

- **Vinyl and interchangeable players** — The vinyl player spins the album on a record, with an arc-shaped progress ring and smoke that follows the cover colors. You can also switch to Classic, Frame, Beach, Fireplace, Minimal, and other player styles.
- **Dynamic themes** — Color smoke, snow, cherry blossoms, aurora, ocean, starry sky, meteor shower, and other themes each have a continuously changing background. Appearance styles such as Pop and Haze are also available.
- **Apple Music-style dock** — A glass tab bar with a sliding highlight on the selected item. When the phone is rotated to landscape, the dock becomes vertical and pairs with a capsule mini player.
- **Synced lyrics** — Lyrics can follow the song during playback, with styles such as glow, karaoke, and bounce.
- **Offline listening** — Download a whole album or playlist at once. When everything is saved, the download button turns green.
- **Audio effects and playback controls** — Advanced mode includes a 10-band equalizer, plus 8D surround, concert-hall reverb, crossfade, and a cassette-style effects interface.
- **Playlist import** — Paste a public playlist or album link from Zyx, SoundCloud, Spotify, or YouTube Music to rebuild the list in the original order.
- **Cross-platform** — The same app installs on iPhone and Android.

## What changed in Zyx Fork vs. upstream

This fork adds the following on top of the original features:

### Ten interface languages

The interface supports English, Vietnamese, Simplified Chinese, Traditional Chinese (Mandarin), Japanese, Korean, Thai, Russian, French, and Spanish. Settings, the account sidebar, and first-run onboarding share one grouped language list. Each row shows the language’s native name, the name in the current interface language, and a selected mark.

On first launch, the app picks an interface language from the system language. If there is no match, it uses English. Signing in with Google or restoring from the cloud keeps the language already chosen on this phone.

### Preset fonts and custom fonts

The font page offers System Default, HarmonyOS Sans, Serif, and Papyrus, and you can import a local `.ttf` or `.otf` file. HarmonyOS Sans, Serif, and a Papyrus-compatible face for Android are bundled so those presets still render when the system does not include them. The page has a live preview. The choice is kept after restart, and imported files can be removed. An old sans-serif, monospace, or rounded choice falls back to System Default. If a font file fails to load, text falls back to the system default font.

### Dot theme removed

The `dot` theme has been removed. If an old local setting or cloud backup still points to Dot, the app switches to the default Haze theme. If the Halo player background is Dot, it returns to the `album` cover.

### Installs next to the original app and shares the cloud library

This fork uses a separate app identity, so it can be installed on the same phone as original Zyx:

- App name: `Zyx Fork`
- Android package name and iOS bundle ID: `com.mistyrinka.zyxfork`

Google sign-in still returns to the existing `zyx://auth-callback`, so the original backend and shared cloud library continue to work. When a theme is restored from the cloud, the language and font already chosen on this phone are kept, so they are not overwritten by `en` / `vi` or a missing font field in an upstream backup.

Both apps use `zyx://`. If both are installed and the system asks which app to open, choose `Zyx Fork`.

### Updates

Expo over-the-air updates from the original author are turned off. Installed content is whatever was bundled in that build. The in-app update check has also been removed. To move to a new version, download the installer again and install it over the existing app.

### Independent versioning and releases

Fork versions follow [VERSIONING.md](VERSIONING.md), for example `1.5.0-fork.1`. GitHub release notes are written in Traditional Chinese. Android installers are signed with this fork’s own release key, so later fork versions can upgrade in place.

### Android requirements and installer verification

Android requires Android 12 or later on a 64-bit (`arm64-v8a`) device. The release page provides `Zyx-arm64-v8a.apk`. Every GitHub Release also includes `SHA256SUMS.txt`, and the release notes include SHA-256 checksums so you can confirm the installer is complete and unmodified after download.

## Download and install

Get installers from [Zyx Fork Releases](https://github.com/Misty-Rinka/zyx-fork/releases). Pre-releases appear on the same page.

### Android

Android 12 or later and a 64-bit (`arm64-v8a`) device are required. The installer is `Zyx-arm64-v8a.apk`.

1. Download `Zyx-arm64-v8a.apk` and open it on the phone to install.
2. If the system asks, allow the browser or file app to install apps from unknown sources.

### iPhone

This app is not on the App Store yet, so it must be signed before install:

1. Download `Zyx-unsigned.ipa`.
2. Sign and install it with [Sideloadly](https://sideloadly.io), [AltStore](https://altstore.io), SideStore, ESign, or TrollStore.

### Verify SHA-256

Every GitHub Release includes `SHA256SUMS.txt`, and the release notes include a `## SHA-256 校驗碼` block. After download, check the checksums to confirm the installer is complete and unmodified. On a computer, run `sha256sum -c SHA256SUMS.txt` in the same folder.

## Report a problem

1. In the app, open **Settings › Logs**.
2. Share the log, add a short description, and file it as an Issue in this repository.

The original Zyx community and Discord are still maintained upstream: [henrywizzrd/zyx](https://github.com/henrywizzrd/zyx).

## Build from source

Node.js 22 is required. iOS builds need a Mac with Xcode. Android builds need JDK 17 and the Android SDK.

```bash
git clone https://github.com/Misty-Rinka/zyx-fork.git
cd zyx-fork
npm ci
npx expo run:ios       # or: npx expo run:android
```

This project is built with Expo and React Native. Version rules are in [VERSIONING.md](VERSIONING.md).

## Contributors

- **Upstream author**: [Henry Wizzrd](https://github.com/henrywizzrd), creator of the original Zyx
- **Fork maintainer**: [Misty-Rinka](https://github.com/Misty-Rinka)
- **AI collaborators**: Claude, Cursor, Hark, Muse, Doubao (豆包), Qwen (千問), and Pickle, which helped with code, translations, reviews, and the release workflow

## License

[MIT](LICENSE) © Henry Wizzrd. You may use and modify the code, and you must keep the copyright notice. This fork uses the same MIT license and thanks upstream [henrywizzrd/zyx](https://github.com/henrywizzrd/zyx).
