# 爵士樂人機互動機器學習伴奏

以機器學習為真人演奏者產生即時互動伴奏的實作專題。

## 工作流程
- 開始前先讀 `docs/STATUS.md` 與 `docs/DECISIONS.md`。
- 結束前更新 `docs/STATUS.md`：完成的事、下一步、未解問題。
- 同時更新 `docs/STATUS.md` 的「目前階段」：`現在：` 與 `接著：` 各一句，12 字以內，讓使用者在同步面板一眼看懂進度。
- 使用者確認的決定才寫入 `docs/DECISIONS.md`，並附理由；未確認的放在 `STATUS.md` 的「待決定」。
- 各 session 看不到彼此的對話，重要結論必須寫進 `docs/`。
- 不要與其他 session 同時修改同一批檔案。

## 跨電腦（Windows 與 macOS）
- 開始前 `git pull`，換電腦前 commit 並 push。
- 程式路徑使用相對路徑與 `pathlib`，不寫死 `D:\` 或 `/Users/`。
- 資料集、模型權重、金鑰不進 Git；資料來源與取得方式記在 `docs/`。

## 目錄
- `docs/`：狀態、決定；`docs/research/` 放文獻整理
- `src/`：程式碼
- `data/`、`models/`：只存在本機，Git 忽略
