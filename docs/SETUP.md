# 環境安裝

使用 Python 3.12。`.venv` 不進 Git，兩台電腦各自建立。

## Windows（NVIDIA GPU）
```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install torch==2.14.1+cu126 --index-url https://download.pytorch.org/whl/cu126
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe src\check_env.py
```

## macOS（Apple Silicon；2026-12-30 於 M4 Pro 實測通過）
```bash
git clone https://github.com/hawayswei/jazz-accompanist.git ~/jazz-accompanist
cd ~/jazz-accompanist
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python src/check_env.py
```
