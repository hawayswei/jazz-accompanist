# 決定紀錄

| 日期 | 決定 | 理由 |
|---|---|---|
| 2026-12-30 | 用 section 分類多個 session，不用新版 Project | 不想讓任務堆疊在同一個主對話 |
| 2026-12-30 | Windows 端專案放在 `D:\jazz-accompanist` | 使用者指定 |
| 2026-12-30 | Windows 環境用 Python 3.12、venv、PyTorch 2.14.1（CUDA 12.6） | 使用者委託 Claude 選擇；3.12 已安裝，GTX 1650 Ti 實測可用 |
| 2026-12-30 | MacBook Pro（M4 Pro）為主力：coding、訓練、即時推論與展示；Windows 為輔助：CUDA 專用程式、長時間小型訓練、對照實驗；不足時才用雲端 GPU | Mac 記憶體較大，模型變大時較有餘裕（依規格判斷）；小型 LSTM 實測 GPU 快 1.31 倍、CPU 快 1.25 倍（見 `STATUS.md`）；即時延遲兩台都尚未測試 |
| 2026-12-30 | GitHub repo 先公開，之後改私有 | GitKraken 免費版只支援公開的遠端 repo；目前內容沒有敏感資料 |
| 2026-12-30 | 先用 Remote Control 從 Windows 操作 Mac，暫時不用 SSH | 使用者決定；程式仍在 Mac 執行，使用時 Mac 需開機且 Claude 保持開啟 |
| 2026-12-30 | 兩台共用 `main`，不為電腦各開分支；同時改不同功能時才開 `feature/...` | 避免每次換電腦都要合併 |
| 2026-12-30 | 用 `tools/sync-panel` 面板查看兩台同步狀態，狀態存於 `refs/sync/*` | GitKraken 看不到另一台未 commit 或未 push 的內容；只上傳匿名狀態 |
| 2026-12-30 | 面板用 `docs/TOPICS.json` 記錄可改名的大尺度事項，不列任務細項 | 細項與 Claude 內建任務清單重複；事項名稱需跨對話、跨電腦保留 |
