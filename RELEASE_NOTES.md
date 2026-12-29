【暫未進行實機驗證】

# Zyx Fork v1.5.0-fork.2-pre.4

> **重要提醒：下個版本將移除帳號密碼（Email／密碼）登入功能。**
> 需要使用帳號密碼登入的用戶，**請停留在這個版本（`v1.5.0-fork.2-pre.4`）**，不要升級到下個版本。
> 未來我們也可能在特定版本重新加入這項功能，但這不是必須的，也不作承諾。

預發布版，基於原版 Zyx `v1.5.0`，接在 `v1.5.0-fork.2-pre.3` 之後。本版彙整 `pre.3` 之後的 PR #16～#20：UI 效能最佳化、剩餘 P2 與安全收尾、上游遺留清理、上游 Supabase 受限提示、翻譯修正，以及錯誤回報表單與開發文件。另外，上游 Supabase 的線上登入經實測已恢復功能（2026-12-29）。

> 此版本的最終程式碼在發版前未重新執行型別檢查或 lint（PR #17 併入前曾以 `tsc --noEmit` 檢查），也尚未在實機上驗證。

## 相較於 v1.5.0-fork.2-pre.3 的變更

### UI 效能（PR #16）

- **毛玻璃元件記憶化**：`useGlass()` 的結果依模糊等級記憶化，`GlassFill` 加上 `React.memo`，減少重複渲染。
- **手動「高」模糊加入低 FPS 守衛**：手動選「高」時也會像「自動」一樣量測幀率，確認持續低幀率才自動降級並提示；手動選「低」或「關閉」永遠不會被改動，重新點選「高」會重新量測。
- **封面圖快取**：記住實際載入成功的候選連結（最多 300 筆），重複顯示時直接從成功的來源開始，不再每次從頭試錯。
- **透鏡（Lens）在分頁隱藏時停止每幀量測**，減少背景運算。
- **動態消息**：排序只在需要時執行、每篇只計分一次，載入更多改以 `Set` 去重。
- **播放清單列**：抽出 `React.memo` 的列元件，並在 `ProfileFeed` 記憶化清單項目，減少不必要的重繪。

### 資料與安全（PR #16、#18）

- **播放歷史自動裁剪**：只保留最新 2000 筆，且只在超過上限時才執行裁剪。
- **播歌不再觸發整輪公開播放清單同步**：改用獨立的播放清單版本訊號，只有播放清單本身變動時才同步。
- **重排播放清單後清除殘留列**（`position >= 1000000`），避免殘留資料。
- **遠端鎖定連結只允許 `https:`**：長度上限 2048，`javascript:`、`zyx://`、`http:` 等一律不開啟。
- **裝置 ID 改用 Web Crypto 產生 UUID**（`randomUUID`，或 `getRandomValues` 組 UUID v4）；只有在執行環境完全沒有 Web Crypto 時才退回舊方式。
- **崩潰回報開關**：寫入失敗時還原為原值並同步開關畫面，不會讓開關顯示與實際不符。
- **公開清單封面網址**：上傳完成後重新讀取再寫入，避免同一部裝置上多個封面同時上傳時互相覆蓋（跨裝置同時上傳仍非原子）。
- **歌詞快取**上限 200 首（最舊的先淘汰）；已在載入中的歌詞不再重設狀態。
- **核心程式的空 `catch` 加上日誌**：`fxEngine.ts` 15 處、`ytmusic.ts` 8 處、`audioPlayer.ts` 7 處，共 30 處；只在真正出錯時記一筆，不改變控制流。

### 上游遺留清理與隱私（PR #18、#20）

- **移除上游募資**：刪除 `.github/FUNDING.yml` 與 `docs/donate.png`。
- **Sentry 預設完全停用**：移除上游硬編碼 DSN 與 `app.json` 的上游 Sentry Expo 外掛（原指向 `zyx-sg` 的 Sentry 專案）；只有在建置時另行設定 `EXPO_PUBLIC_SENTRY_DSN` 才會啟用。本機日誌與崩潰回報設定不受影響。
- **`package.json` 套件名稱改為 `zyx-fork`**。
- **README 新增「上游 Supabase 服務」說明**：說明與原版共用上游 Supabase（帳號與雲端同步）、哪些線上功能依賴它，以及上游額度受限時 Google 登入與雲端同步受影響、本機播放與已下載／快取的內容仍正常。
- **上游 Supabase 受限時的友善提示**：偵測 `exceed_egress_quota`／`exceed_cached_egress_quota` 等回應，在畫面頂部顯示可關閉、不攔截操作的一次性提示（10 種語系），不寫死配額數字。
- **目前在線登入經實測已恢復功能**（2026-12-29）：上游 Supabase 的受限狀況已解除，Google 等線上登入與雲端同步可正常使用；只有在日後再次遇到受限時，才會顯示上述提示。
- **移除未使用的 `channel.ts`／`isStableBuild()`**，並把測試用 debug 區塊改由 `IS_LAB` 控制（原本在關閉 OTA 後等於對所有使用者顯示）。
- **修正 2 處 `rules-of-hooks`**：`HomeSwitcher` 與 `AlexBubble` 把迴圈內呼叫的 `useAnimatedStyle` 拆成獨立小元件（`Seg`、`ZzzChar`）。
- **其他修正**：`ArtSlab` 移除未使用的輕量模式、`reorderPlaylist` 位置查詢改用 `?? -1`、`ErrorBoundary` 改為延遲載入多語系。

### 錯誤回報、文件與開發者（PR #17、#18、#19、#20）

- **新增繁體中文錯誤回報表單**（`.github/ISSUE_TEMPLATE/bug_report.yml`）：Fork 版本、系統與裝置、是否同時安裝原版 Zyx、重現步驟、選填的「設定 › 日誌」內容。
- **新增 `SECURITY.md`**：安全性問題回報方式，以及上游 Supabase 依賴、Sentry 預設關閉、安裝檔校驗等範圍說明。
- **README／README.en 新增「貢獻者」段落**。
- **`package.json` 新增 `typecheck` 腳本**（`tsc --noEmit`）。
- **修正 lint 錯誤**：`GlassWarning` 的參數由 `use` 改名為 `apply`（原名會被當成 React 的 `use()` hook），`GlassLab`、`LogScreen` 的 JSX 引號改為 `&quot;`。
- **移除 `.claude/skills` 與 `.specify`**（共 128 個檔案、皆為 AI 工具目錄，不含應用程式程式碼），並加入 `.gitignore`。

### 翻譯修正（PR #16、#18）

- **法語**：`dock` 不再誤譯為「quai（碼頭）」（共 9 個鍵），`studio.eng.dockBlur` 改為「Dock transparent」，`settings.dockLiveHint` 改寫為更清楚的法語；修正 `studio.rim.hint`、`settings.hapticsHint` 的英文前綴（`Off:` → `Désactivé :`）。
- **俄語**：`settings.dockHint`／`settings.dockLabels` 的 `этикетки` 改為 `подписи`，`studio.blurLevel` 改為 `Размытие дока`；`studio.lens.hint` 的 `Off:` 改為 `Выключено:`。
- **西語**：`dock` 相關字串統一不再使用 `barra`（`settings.dockBar` 的「Barra」為樣式選項標籤，保留不改）；`Off:` 改為 `Desactivado:`。
- 新增 Supabase 受限提示所需的 3 個字串到全部 10 張語系表。

### 實機複查建議

- Android 手動選「高」模糊後的幀率降級與提示；分頁切換時透鏡是否停止量測
- 播歌時不再觸發公開清單同步；播放歷史超過 2000 筆後的裁剪
- 遠端鎖定畫面的連結（僅 `https:` 可開啟）
- 上游 Supabase 受限時的頂部提示條（可關閉、不擋操作）
- 崩潰回報開關寫入失敗時是否自動彈回原值
- 動態消息載入更多、播放清單重排與列重繪

## v1.5.0-fork.2-pre.3 已包含（相較於 v1.5.0-fork.2-pre.2）

- PR #13 第一批 P0／P1 修復：多裝置備份先合併再上傳（只增不減）、還原播放清單不再丟歌、跨帳號保護、備份重試與共享清單同步退避、Sentry 去識別化擴充、根層 `ErrorBoundary`、畸形深層連結忽略、Crossfade／歌詞快取／字型切換修正。
- `pre.1`／`pre.2`：四款預置字體與自訂字體匯入、可關閉「直播」分頁、移除「支援 Zyx」、診斷數據預設關閉、Android 12+ Glass 模糊、新增俄／法／西語、Android 觸感回饋、「隱匿模式」與一鍵清除記錄；帳戶側欄間距與圖磚高度、法／西／俄文介面文字修正。

## 安裝包與運行需求

- Android 最低系統需求為 Android 12（API 31）。
- Android 只提供 64 位元安裝檔 `Zyx-arm64-v8a.apk`。
- 本次預發布未提供 iPhone 安裝檔；未簽名的 `Zyx-unsigned.ipa` 因 GitHub macOS runner 容量不足未能建置。
- 每個 GitHub Release 都會附上 `SHA256SUMS.txt`，發行說明也會列出 SHA-256 校驗碼，下載後可用來確認安裝檔完整、未被竄改。

Android 安裝檔使用本分叉自己的發行簽署金鑰，之後的分叉版本可以互相覆蓋升級。

## 安裝

### Android

需要 Android 12 以上，且為 64 位元（`arm64-v8a`）裝置。

1. 下載 `Zyx-arm64-v8a.apk`，在手機上開啟後安裝。
2. 若系統詢問，請允許瀏覽器或檔案應用程式安裝未知來源的應用程式。
3. 下載後請核對發行說明中的 SHA-256 校驗碼，或下載 `SHA256SUMS.txt` 後在同一資料夾執行 `sha256sum -c SHA256SUMS.txt`。

### iPhone

（本次預發布未附 IPA，以下步驟供之後的版本參考。）

這個應用程式尚未上架 App Store，需要自行簽署後安裝：

1. 下載 `Zyx-unsigned.ipa`。
2. 使用 Sideloadly、AltStore、SideStore、ESign 或 TrollStore 簽署並安裝。
3. 下載後請核對發行說明中的 SHA-256 校驗碼，或下載 `SHA256SUMS.txt` 後在同一資料夾執行 `sha256sum -c SHA256SUMS.txt`。

## 與原版並存

這個分叉可以和原版 Zyx 裝在同一支手機上：

- 應用程式名稱：`Zyx Fork`
- Android 套件名稱與 iOS Bundle ID：`com.mistyrinka.zyxfork`

Google 登入仍回到原有的 `zyx://auth-callback`，因此可以繼續使用原本的後端，雲端音樂庫也能共用。

原版 Zyx 與 Zyx Fork 都使用 `zyx://`。若兩套應用程式同時安裝，開啟 `zyx://` 連結或完成 Google 登入時，系統可能跳出選擇視窗，請選 `Zyx Fork`。在 iPhone 上，Google 登入通常會由應用程式內的驗證流程直接接回，不一定會出現選擇視窗。

這個分叉已關閉原作者的 Expo 線上更新。之後若要換成新版本，請重新下載安裝檔並覆蓋安裝。

## 本預發布版包含的檔案

本預發布版僅包含 Android（arm64-v8a）APK：iOS 未簽署 IPA 因 GitHub macOS runner 容量不足未能建置（與 `v1.5.0-fork.2-pre.2` 相同情況），將留待之後的版本補上。
