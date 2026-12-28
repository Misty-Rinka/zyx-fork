<p align="center">繁體中文 | [English](./README.en.md)</p>

<div align="center">

<img src="assets/icon.png" width="128" alt="Zyx Fork 應用程式圖示" />

# Zyx Fork

**以原版 [Zyx](https://github.com/henrywizzrd/zyx) 為基礎的 iPhone 與 Android 音樂播放器分叉。**  
保留原版的播放器、動態主題與離線收聽，並加入多語言介面、自訂字體，以及可與原版並存的獨立安裝身分。

[![下載](https://img.shields.io/github/v/release/Misty-Rinka/zyx-fork?include_prereleases&label=Download&style=for-the-badge&color=8B5A2B)](https://github.com/Misty-Rinka/zyx-fork/releases)
![平台](https://img.shields.io/badge/iOS%20%7C%20Android-1f1f1f?style=for-the-badge)
[![授權：MIT](https://img.shields.io/badge/License-MIT-3d3d3d?style=for-the-badge)](LICENSE)

</div>

<p align="center">
  <img src="docs/screenshots/portrait.png" width="100%" alt="原版 Zyx 的音樂庫、黑膠播放器與同步歌詞" />
</p>
<p align="center">
  <img src="docs/screenshots/landscape-player.png" width="80%" alt="橫向黑膠播放器與同步歌詞" />
</p>
<p align="center">
  <img src="docs/screenshots/landscape-home.png" width="49%" alt="橫向首頁與直向底部欄" />
  <img src="docs/screenshots/landscape-lyrics.png" width="49%" alt="橫向 Pop 播放器與同步歌詞" />
</p>

原版專案：[henrywizzrd/zyx](https://github.com/henrywizzrd/zyx)。本倉庫是獨立維護的分叉，安裝檔請從 [Zyx Fork Releases](https://github.com/Misty-Rinka/zyx-fork/releases) 下載。

---

## 原版 Zyx 主要功能

原版 Zyx 是給 iPhone 與 Android 使用的音樂播放器，重視畫面與聽感。目前這個分叉仍建立在上游 `v1.5.0` 之上，因此下列能力都還在：

- **黑膠與可更換的播放器** — 黑膠播放器會讓專輯在唱片上旋轉，外圈有弧形進度條，背景煙霧會跟著封面配色。也可以改用經典、相框、海灘、壁爐、極簡等播放器樣式。
- **動態主題** — 彩色煙霧、雪、櫻花、極光、海洋、星空、流星雨等主題，各自帶有持續變化的背景。也可以使用 Pop、Haze 等外觀風格。
- **Apple Music 風格底部欄** — 玻璃質感分頁列，選取時有滑動高亮。手機轉成橫向時，會改成直向底部欄，並搭配膠囊形迷你播放器。
- **同步歌詞** — 播放時可跟著歌曲顯示歌詞，並可選擇發光、卡拉 OK、彈跳等歌詞樣式。
- **離線收聽** — 可一次下載整張專輯或整份播放清單。全部存好後，下載按鈕會變成綠色。
- **音效與播放控制** — 進階模式提供 10 段均衡器；另有 8D 環繞、音樂廳混響、交叉淡化（crossfade），以及卡帶造型的音效模式介面。
- **匯入播放清單** — 可貼上 Zyx、SoundCloud、Spotify 或 YouTube Music 的公開播放清單或專輯連結，依原順序重建清單。
- **跨平台** — 同一套應用程式可安裝在 iPhone 與 Android。

## 相比原版，Zyx Fork 的主要變化

這個分叉在原版功能之上，另外做了這些調整：

### 十種介面語言

介面支援英文、越南文、簡體中文、繁體中文（國語）、日文、韓文、泰文、俄文、法文、西班牙文。設定、帳戶側欄與首次使用導覽共用同一套分組語言列表。每一列有該語言的本地名稱、以目前介面語言顯示的名稱，以及單選標記。

第一次開啟時，會依系統語言自動選擇介面語言；無法對應時使用英文。登入 Google 或從雲端還原時，這支手機已選的語言會保留。

### 預置字體與自訂字體

設定裡的字體頁可選跟隨系統、HarmonyOS Sans、Serif、Papyrus，也可以從本機匯入 `.ttf` 或 `.otf` 字體檔。HarmonyOS Sans、Serif 與 Android 上的 Papyrus 相容字體隨應用程式提供，避免系統缺字時無法顯示。頁面上有即時預覽；選擇會在重啟後保留；匯入的檔案可以移除。舊的無襯線、等寬、圓體選項若仍留在設定裡，會回到跟隨系統。字體檔若載入失敗，會自動回到系統預設字體。

### 移除 Dot 主題

已移除 `dot` 主題。舊的本機設定或雲端備份若仍指向 Dot，會自動改用預設 Haze 主題；Halo 播放器若背景為 Dot，會改回 `album` 專輯封面。

### 與原版並存，並共用雲端音樂庫

這個分叉使用獨立的應用程式身分，可以和原版 Zyx 裝在同一支手機上：

- 應用程式名稱：`Zyx Fork`
- Android 套件名稱與 iOS Bundle ID：`com.mistyrinka.zyxfork`

Google 登入仍回到原有的 `zyx://auth-callback`，因此可以繼續使用原本的後端，雲端音樂庫也能共用。從雲端還原主題時，這支手機已選的語言與字體會保留，避免被上游備份裡的 `en`／`vi` 或缺少字體欄位的資料覆蓋。

兩套應用程式都使用 `zyx://`。同時安裝時，若系統跳出選擇視窗，請選 `Zyx Fork`。

### 上游 Supabase 服務（帳號與雲端同步）

Zyx Fork 與原版共用上游 [henrywizzrd/zyx](https://github.com/henrywizzrd/zyx) 的 Supabase 後端，讓原版與分叉可以使用同一組帳號，不必重新註冊。Google 登入、個人檔案、雲端音樂庫備份、公開播放清單、音樂房間與社群等線上功能都靠這個服務。

上游 Supabase 由原版作者維護與付費，本分叉無法保證它一直可用。若上游因流量額度受限或暫時無法連線，**Google 登入與雲端同步會受到影響**，App 也會顯示提示；**本機播放、已下載的歌曲與快取仍可正常使用**，本機音樂庫與播放紀錄不受影響。

### 更新方式

已關閉原作者的 Expo 線上更新，安裝後的程式內容以該次建置為準。應用程式內的更新檢查也已拿掉。之後若要換成新版本，請重新下載安裝檔並覆蓋安裝。

### 獨立版本與發行

分叉版本號依 [VERSIONING.md](VERSIONING.md) 管理，例如 `1.5.0-fork.1`。GitHub 發行說明使用繁體中文。Android 安裝檔使用本分叉自己的發行簽署金鑰，之後的分叉版本可以互相覆蓋升級。

### Android 系統需求與安裝檔校驗

Android 需要 Android 12 以上，且為 64 位元（`arm64-v8a`）裝置。發行頁只提供 `Zyx-arm64-v8a.apk`。每個 GitHub Release 都會附上 `SHA256SUMS.txt`，發行說明裡也有 SHA-256 校驗碼，下載後可用來確認安裝檔完整、未被竄改。

## 下載與安裝

請從 [Zyx Fork Releases](https://github.com/Misty-Rinka/zyx-fork/releases) 取得安裝檔。預發布也會出現在同一頁。

### Android

需要 Android 12 以上，且為 64 位元（`arm64-v8a`）裝置。安裝檔為 `Zyx-arm64-v8a.apk`。

1. 下載 `Zyx-arm64-v8a.apk`，在手機上開啟後安裝。
2. 若系統詢問，請允許瀏覽器或檔案應用程式安裝未知來源的應用程式。

### iPhone

這個應用程式尚未上架 App Store，需要自行簽署後安裝：

1. 下載 `Zyx-unsigned.ipa`。
2. 使用 [Sideloadly](https://sideloadly.io)、[AltStore](https://altstore.io)、SideStore、ESign 或 TrollStore 簽署並安裝。

### 核對 SHA-256

每個 GitHub Release 都會附上 `SHA256SUMS.txt`，發行說明裡也有 `## SHA-256 校驗碼`。下載後請核對校驗碼，確認安裝檔完整、未被竄改。在電腦上可於同一資料夾執行 `sha256sum -c SHA256SUMS.txt`。

## 回報問題

1. 在應用程式中開啟 **設定 › 日誌**。
2. 分享日誌，並附上簡短說明，回報到本倉庫的 Issue。

原版 Zyx 的社群與 Discord 仍由上游維護：[henrywizzrd/zyx](https://github.com/henrywizzrd/zyx)。

## 從原始碼建置

需要 Node.js 22。iOS 建置需要安裝 Xcode 的 Mac；Android 建置需要 JDK 17 與 Android SDK。

```bash
git clone https://github.com/Misty-Rinka/zyx-fork.git
cd zyx-fork
npm ci
npx expo run:ios       # 或：npx expo run:android
```

本專案以 Expo 與 React Native 建置。版本號規則見 [VERSIONING.md](VERSIONING.md)。

## 貢獻者

- **上游作者**：[Henry Wizzrd](https://github.com/henrywizzrd)，原版 Zyx 的作者
- **分叉維護**：[Misty-Rinka](https://github.com/Misty-Rinka)
- **AI 協作工具**：Claude、Cursor、Hark、Muse、豆包、千問、Pickle，參與了程式碼、翻譯、審核與發行流程

## 授權

[MIT](LICENSE) © Henry Wizzrd。你可以自由使用與修改程式碼，但需保留著作權聲明。本分叉沿用同一份 MIT 授權，並向上游 [henrywizzrd/zyx](https://github.com/henrywizzrd/zyx) 致謝。
