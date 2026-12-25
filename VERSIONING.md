# Zyx Fork 版本號標準

本文件規定 Zyx Fork 的版本號、Git 標籤、GitHub 發行與更新日誌寫法，方便之後維護與追查。

## 兩個版本欄位

### `app.json` 的 `expo.version`

`expo.version` 保持與上游 Zyx 相同的三段數字版本，格式為 `<上游版本>`。目前上游版本是 `1.5.0`。

這個值會寫入：

- iOS 的 `CFBundleShortVersionString`
- Android 的 `versionName`

這兩個系統欄位需要合規的數字版本，因此分叉後綴只放在 `expo.extra.forkVersion`，不寫進 `expo.version`。

同步新的上游版本時，先把 `expo.version` 改成新的上游三段數字，例如從 `1.5.0` 改成 `1.6.0`。

### `app.json` 的 `expo.extra.forkVersion`

`expo.extra.forkVersion` 是分叉發行版本的唯一依據。持續整合流程讀取這個欄位，用來決定 GitHub 標籤與發行標題。

第一次預發布設為：

```text
1.5.0-fork.1-pre.1
```

這個欄位必須存在。若缺少、格式不符，或其上游前綴與 `expo.version` 不一致，建置會在開始前失敗，不會改用 `expo.version` 當標籤。

## GitHub 標籤與發行命名

標籤一律加上前綴 `v`，內容等於當時的 `forkVersion`。

### 預發布

格式：`v<上游版本>-fork.<N>-pre.<M>`

範例：

- `v1.5.0-fork.1-pre.1`
- `v1.5.0-fork.1-pre.2`

GitHub 上標記為預發布。標題為 `Zyx Fork v<forkVersion>`，例如 `Zyx Fork v1.5.0-fork.1-pre.1`。

### 正式版

格式：`v<上游版本>-fork.<N>`

範例：

- `v1.5.0-fork.1`
- `v1.5.0-fork.2`

GitHub 上標記為正式發行，並設為最新正式版。標題同樣為 `Zyx Fork v<forkVersion>`，例如 `Zyx Fork v1.5.0-fork.1`。

## 如何遞增

- `<上游版本>`：跟隨 `expo.version`，與上游 Zyx 的三段數字一致。
- `<N>`：同一個上游版本底下，第幾次分叉發行線。第一次為 `1`。
- `<M>`：同一條發行線裡，第幾次預發布。第一次為 `1`。

實際規則：

1. 同一個上游版本的第一條分叉發行線，從 `fork.1` 開始。
2. 同一條發行線若還在預發布，修正後把 `<M>` 加一，例如 `pre.1` 改為 `pre.2`。
3. 預發布確認可轉正式版時，拿掉 `-pre.<M>`，例如 `1.5.0-fork.1-pre.2` 轉成 `1.5.0-fork.1`。
4. 同一個上游版本若再做下一條正式發行線，把 `<N>` 加一，例如 `fork.1` 之後是 `fork.2`。若先走預發布，則從該 `<N>` 的 `pre.1` 開始。
5. 同步新的上游版本時，例如從 `1.5.0` 升到 `1.6.0`，把 `<N>` 重設為 `1`。新的第一個版本可以是 `1.6.0-fork.1-pre.1` 或直接 `1.6.0-fork.1`。

每次準備發布前，同步更新這三處：

1. `app.json` 的 `expo.extra.forkVersion`
2. 根目錄的 `RELEASE_NOTES.md`，並改寫標題與版本措辭，使其符合這次要發布的 `forkVersion`
3. 若上游版本有變，再更新 `expo.version`

同一個 `forkVersion` 不可重複發布。若該標籤或 Release 已存在，先遞增版本號，再重新建置。建置開始前就會檢查格式、上游前綴與標籤，避免 Android 與 iOS 都編完才發現版本重複。

## 更新日誌語言

`RELEASE_NOTES.md` 與所有 GitHub 發行說明，一律只使用繁體中文（國語）撰寫。

檔名、套件識別碼、網址協定與產品名稱可保留原文，例如 `Zyx-arm64-v8a.apk`、`com.mistyrinka.zyxfork`、`zyx://`、Sideloadly。說明文字本身使用繁體中文。

## 發布方式

在 `main` 分支：

- 在 GitHub 工作流程頁手動執行，或提交訊息含有 `[build]` 且不含 `[release]`：建立預發布。此時 `forkVersion` 必須帶 `-pre.<M>`。
- 提交訊息含有 `[release]`：建立正式版。此時 `forkVersion` 不可帶 `-pre.<M>`。

兩種流程都會讀取 `expo.extra.forkVersion`，附上 `Zyx-arm64-v8a.apk`、`Zyx-unsigned.ipa`、`SHA256SUMS.txt`。發行說明以 `RELEASE_NOTES.md` 為底稿，並在 GitHub Release 內文附上 SHA-256 校驗碼；倉庫裡的 `RELEASE_NOTES.md` 不會被改寫。Android 安裝檔只提供 64 位元 `arm64-v8a`，系統需求為 Android 12 以上。

非 `main`、也非 `release-*` 的特性分支若提交 `[build]`，只會上傳建置產物，不會建立 GitHub 發行。這是預期行為，不是發布失敗。

Android 安裝檔使用本分叉自己的發行簽署金鑰，之後同一條分叉發行線可以直接覆蓋升級。
