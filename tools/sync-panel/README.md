# sync-panel

在 Claude Code 顯示 Windows 與 Mac 兩台電腦的 `jazz-accompanist` 同步狀態。只在 Git 遠端是 `hawayswei/jazz-accompanist` 的資料夾中出現，與資料夾名稱無關。

## 內容
- 輸入框上方的摘要列與側邊面板，標示面板在哪一台執行。
- 最上方的「現在／接著」，取自 `docs/STATUS.md` 的「目前階段」。
- 兩台的同步狀態、最近 3 個 commit、`docs/STATUS.md` 的下一步。
- 「重新整理」與「Pull」；Pull 只做安全快轉，有未 commit 檔案或已分岔時停用。
- `/sync`：立即更新、打開面板，並用文字回覆狀態。

## 上傳的資料
每台只把自己的狀態寫到 GitHub 的 `refs/sync/win` 或 `refs/sync/mac`，欄位為電腦代號、時間、commit 編號、未 commit 檔案數、未 push 與未 pull 的 commit 數。不含檔名、路徑、分支名稱或信箱。repo 公開時，這些資料也是公開的。

只有開著本專案的對話時才會更新；另一台超過 10 分鐘沒有回報會標為過時。

## 測試
`claude plugin validate tools/sync-panel`
`claude plugin test tools/sync-panel`
