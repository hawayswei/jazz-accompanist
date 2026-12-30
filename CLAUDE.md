# 爵士樂人機互動機器學習伴奏

以機器學習為真人演奏者產生即時互動伴奏的實作專題。

## 工作流程
- 開始前先讀 `docs/STATUS.md` 與 `docs/DECISIONS.md`。
- 每完成一項工作就更新 `docs/STATUS.md`：移到「已完成」、從「下一步」刪除，並補上新的下一步與未解問題。
- `docs/TOPICS.json` 記錄大尺度事項（例如「同步面板設計」），供同步面板顯示：
  - 開始一件新的大事項時新增一筆 `active`，自行取 12 字以內的名稱；不要列任務細項。
  - 使用者確認完成並 commit 後，才改成 `done` 並填 `doneAt`。
  - `isRenamed` 為 `true` 的名稱是使用者取的，不可更改；`id` 一律不改。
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
