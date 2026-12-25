【暫未進行實機驗證】

# Zyx Fork v1.5.0-fork.2-pre.2

這是預發布版本，以原版 Zyx `v1.5.0` 為基礎，接在 `v1.5.0-fork.2-pre.1` 之後。這次只修正法文、西班牙文與俄文的介面文字，以及帳戶側欄在移除「支援 Zyx」後留下的空白；其餘內容與 `v1.5.0-fork.2-pre.1` 相同。帳戶側欄的排版仍需在實機上確認，確認無誤後再等待後續正式版。

## 自 v1.5.0-fork.2-pre.1 以來的變更

### 帳戶側欄間距與圖磚高度

移除「支援 Zyx」後，帳戶側欄在「通知／我的 QR」下方、以及「Collection」與圖磚、底部列之間留下大片空白。直向排版已重新調整：

- 直向圖磚高度維持在 120～152 之間；一般手機上約為 142，也就是寬度受限的圖案仍能填滿圖磚的高度。
- 圖磚內的圖案只在圖磚寬度允許時放大（最多 1.5 倍），不再把空白留在每塊圖磚裡面。
- 多餘的高度平均分配到各區段之間，不再集中成一大片空白。
- 高度計算不再預留已移除的「支援 Zyx」圖磚，橫向也一樣。
- 顯示名稱較長時會自行縮小，`#tag` 仍保持可見。
- 橫向排版不變：圖磚維持 120 的上限，右欄維持置中。

### 法文、西班牙文、俄文介面修正

上一輪審查指出的殘留英文、截斷字串與誤譯已補齊，包含直播相關字眼、`Sentry` 與多語言列表中的破損字串。這一版再修正三種語言剩下的術語問題：

- 西班牙文：底部欄全數改回 `dock`；「Glass」誤譯的 `vaso`（杯子）改為 `vidrio`；模糊效果統一用 `desenfoque`。另外更正兩處殘留的英文 `tap`（改為 `toca`），以及模糊說明中的 `fruncido`（改為 `esmerilado`）。
- 法文：`glassWarn.sub` 原本是破損的句子，已改為「Choisissez un thème plus léger et ZYX sera plus fluide.」；`collection.hint`、`collection.songs` 殘留的英文 `tap` 改為「appuyez sur」。
- 俄文：`studio.blurAutoLow` 的語格改為「в разделе «Внешний вид»」；`np.idleArtist` 改為「на вкладке «Поиск»」。

### 語言表檢查

三份語言表仍使用同一組 1,526 條字串，並保留相同的 `{var}` 佔位符。測試新增：

- 擋下殘留的翻譯片段與黏在一起的大寫字尾
- 擋下字面上的 `\n`
- 品牌名稱（`ColorOS`、`HarmonyOS Sans`、`GitHub`、`YouTube Music`、`Sentry`、`SoundCloud`、`Spotify`、`ZYX`）必須保留原文，並擋下 `CouleurOS`、`Сентри` 這類誤譯

## 安裝包與運行需求

- Android 最低系統需求為 Android 12（API 31）。
- Android 只提供 64 位元安裝檔 `Zyx-arm64-v8a.apk`。
- iPhone 安裝檔仍為未簽名的 `Zyx-unsigned.ipa`。
- 每個 GitHub Release 都會附上 `SHA256SUMS.txt`，發行說明也會列出 SHA-256 校驗碼，下載後可用來確認安裝檔完整、未被竄改。

Android 安裝檔使用本分叉自己的發行簽署金鑰，之後的分叉版本可以互相覆蓋升級。

## 安裝

### Android

需要 Android 12 以上，且為 64 位元（`arm64-v8a`）裝置。

1. 下載 `Zyx-arm64-v8a.apk`，在手機上開啟後安裝。
2. 若系統詢問，請允許瀏覽器或檔案應用程式安裝未知來源的應用程式。
3. 下載後請核對發行說明中的 SHA-256 校驗碼，或下載 `SHA256SUMS.txt` 後在同一資料夾執行 `sha256sum -c SHA256SUMS.txt`。

### iPhone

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
