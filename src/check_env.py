"""檢查這台電腦的運算裝置、MIDI 與音訊環境（不會播放聲音）。"""
import platform
import time

import mido
import sounddevice as sd
import torch


def pick_device() -> str:
    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def train_seconds(device: str, steps: int = 30) -> float:
    """小型 LSTM 的訓練時間，用來比較不同電腦。"""
    torch.manual_seed(0)
    lstm = torch.nn.LSTM(128, 256, num_layers=2, batch_first=True).to(device)
    opt = torch.optim.Adam(lstm.parameters())
    x = torch.randn(32, 256, 128, device=device)

    def step() -> float:
        opt.zero_grad()
        loss = lstm(x)[0].pow(2).mean()
        loss.backward()
        opt.step()
        return loss.item()  # 強制等待 GPU 完成

    for _ in range(3):  # 暖機
        step()
    start = time.perf_counter()
    for _ in range(steps):
        step()
    return time.perf_counter() - start


if __name__ == "__main__":
    print("系統:", platform.platform(), platform.machine())
    print("Python:", platform.python_version(), "| torch:", torch.__version__)
    device = pick_device()
    print("運算裝置:", device)
    if device == "cuda":
        print("GPU:", torch.cuda.get_device_name(0))
    for d in dict.fromkeys([device, "cpu"]):
        print(f"LSTM 訓練 30 步 ({d}): {train_seconds(d):.2f} 秒")
    print("MIDI 輸入:", mido.get_input_names())
    print("MIDI 輸出:", mido.get_output_names())
    print("音訊 API:", [a["name"] for a in sd.query_hostapis()])
    print("預設音訊裝置（輸入, 輸出）:", list(sd.default.device))
