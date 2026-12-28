# 安全性政策

Zyx Fork 是原版 [Zyx](https://github.com/henrywizzrd/zyx) 的獨立分叉，由個人維護，沒有正式的安全回應團隊。

## 回報安全性問題

- **請不要**在公開 Issue 寫出可利用的細節、個人資料或未修補漏洞的重現步驟。
- 目前本倉庫尚未開啟 GitHub 的私密漏洞回報功能。發現安全性問題時，請先開一個不揭露細節的 Issue，只說明「有安全性問題想回報」與大致涉及的範圍；維護者看到後會再提供私下回報的方式。
- 一般程式錯誤（非安全性）請使用[錯誤回報模板](./.github/ISSUE_TEMPLATE/bug_report.yml)。

## 範圍與已知依賴

- **上游 Supabase 後端**：Zyx Fork 與原版共用上游 [henrywizzrd/zyx](https://github.com/henrywizzrd/zyx) 的 Supabase 專案，用於 Google 登入、個人檔案、雲端音樂庫備份、公開播放清單、音樂房間與社群。這個後端由原版作者維護，分叉無法控制其中的資料或存取權限；後端本身的問題請回報上游。
- **Sentry 預設關閉**：分叉不內嵌上游的 Sentry DSN，`app.json` 也不再掛載上游 `@sentry/react-native/expo` 外掛。只有建置時設定了 `EXPO_PUBLIC_SENTRY_DSN`，且使用者在「設定 › 傳送診斷資訊」開啟，才會傳送診斷資料；未設定 DSN 時 Sentry 不會啟動。
- **安裝檔**：請只從 [Zyx Fork Releases](https://github.com/Misty-Rinka/zyx-fork/releases) 下載，並用 `SHA256SUMS.txt` 核對雜湊。
- **授權**：本專案沿用 MIT 授權；若問題屬於上游原版程式碼，也請一併回報給上游。
