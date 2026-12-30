# 目前狀態

更新日期：2026-12-30

## 已完成
- 建立專案架構
- 建立 Windows Python 環境，`src/check_env.py` 測試通過
- 確認兩台分工（見 `DECISIONS.md`）
- 建立公開 GitHub repo 並上傳
- Mac 的 Claude Code 全域偏好設定完成

## 待決定
- 輸入方式：使用者傾向不用 MIDI 裝置，以 dataset 為主；展示時由誰演奏、如何輸入尚未決定
- 專題範圍：伴奏樂器、互動方式

## 硬體
| 項目 | Windows 筆電（HP Pavilion Gaming 17） | MacBook Pro |
|---|---|---|
| CPU | Intel Core i7-10750H，6 核 12 執行緒 | Apple M4 Pro |
| 記憶體 | 23.8 GB | 24 GB（CPU 與 GPU 共用） |
| GPU | NVIDIA GTX 1650 Ti，4 GB VRAM | M4 Pro 內建 GPU（PyTorch 用 MPS） |
| 可用空間 | D: 534 GB | 待補 |

## Windows 環境測試（2026-12-30）
- LSTM 訓練 30 步：GPU 1.23 秒，CPU 7.74 秒
- MIDI：測試時沒有偵測到輸入裝置
- 音訊：可用 MME、DirectSound、WASAPI、WDM-KS；未列出 ASIO
- 尚未測試即時延遲

## 下一步
- 在 MacBook 依 `docs/SETUP.md` 建立環境並執行 `check_env.py`
- 比較兩台 `check_env.py` 的訓練時間
- 需要時在 Mac 手動安裝 `graphify`、`ponytail` skill，其餘隨 claude.ai 帳號同步
- 開始寫模型或報告前，把 repo 改為私有
- 模型設計另開 session 討論
