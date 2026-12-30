# 目前狀態

更新日期：2026-12-30

## 目前階段
- 現在：同步兩台電腦
- 接著：兩台安裝面板

## 已完成
- 建立專案架構
- 建立 Windows Python 環境，`src/check_env.py` 測試通過
- 建立 Mac Python 環境，`src/check_env.py` 測試通過，並與 Windows 比較訓練時間
- 確認兩台分工（見 `DECISIONS.md`）
- 完成同步面板 `tools/sync-panel`，使用者已確認畫面
- 建立公開 GitHub repo 並上傳
- Mac 的 Claude Code 全域偏好設定完成

## 待決定
- 輸入方式：使用者傾向不用 MIDI 裝置，以 dataset 為主；展示時由誰演奏、如何輸入尚未決定
- 專題範圍：伴奏樂器、互動方式

## 硬體
| 項目 | Windows 筆電（HP Pavilion Gaming 17） | MacBook Pro |
|---|---|---|
| CPU | Intel Core i7-10750H，6 核 12 執行緒 | Apple M4 Pro，12 核（8 效能＋4 節能） |
| 記憶體 | 23.8 GB | 24 GB（CPU 與 GPU 共用） |
| GPU | NVIDIA GTX 1650 Ti，4 GB VRAM | M4 Pro 內建 GPU（PyTorch 用 MPS） |
| 可用空間 | D: 534 GB | 837 GiB |

## Windows 環境測試（2026-12-30）
- LSTM 訓練 30 步：GPU 1.23 秒，CPU 7.74 秒
- MIDI：測試時沒有偵測到輸入裝置
- 音訊：可用 MME、DirectSound、WASAPI、WDM-KS；未列出 ASIO
- 尚未測試即時延遲

## Mac 環境測試（2026-12-30）
- macOS 27.3、Python 3.12.10、PyTorch 2.14.1，運算裝置為 MPS
- LSTM 訓練 30 步，執行 3 次：MPS 0.94、0.94、0.95 秒；CPU 6.40、6.20、5.94 秒（使用電池供電）
- MIDI：測試時沒有偵測到輸入或輸出裝置
- 音訊：Core Audio
- 尚未測試即時延遲

## 兩台訓練時間比較
| LSTM 訓練 30 步 | Windows | Mac（3 次中位數） | Windows ÷ Mac |
|---|---|---|---|
| GPU | 1.23 秒（CUDA） | 0.94 秒（MPS） | 1.31 倍 |
| CPU | 7.74 秒 | 6.20 秒 | 1.25 倍 |

這是小型 LSTM 的短測試，不能直接推論到較大的模型或其他架構。

## 下一步
- 在 Windows 與 Mac 安裝同步面板
- 需要時在 Mac 手動安裝 `graphify`、`ponytail` skill，其餘隨 claude.ai 帳號同步
- 開始寫模型或報告前，把 repo 改為私有
- 模型設計另開 session 討論
