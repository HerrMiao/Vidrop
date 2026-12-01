@echo off
setlocal
cd /d "%~dp0"

echo.
echo  ============================================
echo   Vidrop - 全平台视频下载器
echo  ============================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo [错误] 未找到 Python，请先安装 Python 3.9+ 并勾选 "Add to PATH"。
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo [警告] 未找到 Node.js，首次构建前端需要 Node.js 18+。
)

echo [1/4] 检查 Python 依赖...
python -c "import fastapi, uvicorn, yt_dlp" >nul 2>nul
if errorlevel 1 (
  echo       正在安装依赖（fastapi / uvicorn / yt-dlp）...
  python -m pip install -r backend\requirements.txt
  if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

echo [2/4] 检查 FFmpeg...
if not exist "tools\ffmpeg\bin\ffmpeg.exe" (
  where ffmpeg >nul 2>nul
  if errorlevel 1 (
    echo [警告] 未检测到 FFmpeg，1080p+ 视频合并与音频转码会失败。
    echo        请安装 FFmpeg 或在设置中填写路径（详见 README）。
  )
)

echo [3/4] 检查前端构建...
if not exist "frontend\dist\index.html" (
  if not exist "frontend\node_modules" (
    echo       正在安装前端依赖（首次运行需要几分钟）...
    pushd frontend
    call npm install
    popd
  )
  pushd frontend
  call npm run build
  popd
  if not exist "frontend\dist\index.html" (
    echo [错误] 前端构建失败，请手动执行：cd frontend ^&^& npm install ^&^& npm run build
    pause
    exit /b 1
  )
)

echo [4/4] 启动服务： http://127.0.0.1:8000
echo       按 Ctrl+C 可停止服务。
echo.
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:8000"
python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000

endlocal
