#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "============================================"
echo "  Vidrop - 全平台视频下载器"
echo "============================================"

command -v python3 >/dev/null 2>&1 || { echo "[错误] 未找到 python3"; exit 1; }

echo "[1/4] 检查 Python 依赖..."
python3 -c "import fastapi, uvicorn, yt_dlp" >/dev/null 2>&1 || python3 -m pip install -r backend/requirements.txt

echo "[2/4] 检查 FFmpeg..."
if [ ! -f tools/ffmpeg/bin/ffmpeg ] && ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[警告] 未检测到 FFmpeg，1080p+ 视频合并与音频转码会失败（安装方法见 README）。"
fi

echo "[3/4] 检查前端构建..."
if [ ! -f frontend/dist/index.html ]; then
  if [ ! -d frontend/node_modules ]; then
    (cd frontend && npm install)
  fi
  (cd frontend && npm run build)
fi

echo "[4/4] 启动服务： http://127.0.0.1:8000 （Ctrl+C 停止）"
(sleep 2 && (open http://127.0.0.1:8000 2>/dev/null || xdg-open http://127.0.0.1:8000 2>/dev/null || true)) &
python3 -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
