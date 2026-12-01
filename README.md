# Vidrop · 全平台视频下载器

本地运行的全栈 Web 应用：粘贴视频链接 → 解析元数据 → 选择清晰度 → 下载到本地。
由 [yt-dlp](https://github.com/yt-dlp/yt-dlp) 负责解析与抓流，FFmpeg 负责音视频合并与转码。

## 功能

**MVP（已实现）**

- 居中 URL 输入框，支持一键粘贴 / 清空 / 回车解析
- 视频元数据预览：封面、标题、时长、发布者、平台标识
- 画质列表（自动读取 yt-dlp 支持的清晰度，含预估体积），默认 1080p
- 下载类型：视频 + 音频（自动合并为 MP4）/ 仅音频（MP3 192kbps 或 M4A）
- 下载队列：多任务、并发 2 个、实时进度 / 速度 / 剩余时间
- 任务状态：排队中 / 解析中 / 下载中 / 合并中 / 已完成 / 失败 / 已取消
- 取消进行中任务、删除历史记录、打开所在文件夹、浏览器另存
- 设置：本地保存目录
- 深色 / 浅色主题，骨架屏，友好错误提示

**进阶（已实现）**

- Cookies 导入：粘贴 / 上传 `cookies.txt`，或直接读取本机浏览器 Cookie（B 站 1080P+/4K、会员视频、YouTube 年龄限制）
- 代理配置：HTTP / SOCKS5（如 `http://127.0.0.1:7890`）
- 播放列表 / 多 P 视频：弹窗勾选批量下载，可设定清晰度上限
- 任务历史持久化到 `data/history.json`，重启后保留记录

## 目录结构

```
VideosDownload/
├── backend/                 # FastAPI 后端
│   ├── app/
│   │   ├── main.py          # 路由、静态资源托管、封面代理
│   │   ├── downloader.py    # yt-dlp 解析、清晰度整理、错误翻译
│   │   ├── jobs.py          # 下载队列、进度钩子、历史持久化
│   │   └── config.py        # data/config.json 设置存储
│   └── requirements.txt
├── frontend/                # React 18 + Vite + Tailwind CSS
│   ├── src/
│   │   ├── App.jsx
│   │   └── components/      # Header / UrlBar / VideoPreview / PlaylistModal / JobList / SettingsModal
│   └── package.json
├── tools/ffmpeg/            # 内置便携版 FFmpeg（tools/ffmpeg/bin/ffmpeg.exe）
├── data/                    # 运行时生成：settings、cookies、历史记录、日志
├── start.bat                # Windows 一键启动
├── start.sh                 # macOS / Linux 一键启动
└── README.md
```

## 环境要求

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| Python | 3.9+ | 运行后端（yt-dlp 为纯 Python 包，随 requirements 安装） |
| Node.js | 18+ | 仅首次构建前端需要 |
| FFmpeg | 任意较新版本 | **必须**，否则 1080p+ 无法合并、音频无法转码 |

### 安装 FFmpeg

本项目已在 `tools/ffmpeg/bin/ffmpeg.exe` 内置一份便携版 FFmpeg（Gyan.dev essentials 构建），
后端启动时会自动识别，无需额外配置。如果该目录被删除，可通过以下任一方式补齐：

- Windows：`winget install --id Gyan.FFmpeg -e`，或到 [gyan.dev](https://www.gyan.dev/ffmpeg/builds/) 下载
  `ffmpeg-release-essentials.zip`，解压后把 `bin/ffmpeg.exe` 所在目录加入 PATH。
- macOS：`brew install ffmpeg`
- Linux：`sudo apt install ffmpeg`

也可以在「设置 → FFmpeg 路径」中填写 `ffmpeg.exe` 路径或所在目录。

应用启动后可通过顶部设置面板底部的状态行，或 `GET /api/health` 确认 FFmpeg / yt-dlp 是否就绪。

## 快速开始

### Windows

双击 `start.bat`。脚本会自动：

1. 检查 Python，缺失依赖时执行 `pip install -r backend/requirements.txt`
2. 首次运行时 `npm install` 并构建前端
3. 启动服务并打开 <http://127.0.0.1:8000>

### macOS / Linux

```bash
./start.sh
```

### 手动启动（开发模式）

```bash
# 1. 后端
python -m pip install -r backend/requirements.txt
python -m uvicorn app.main:app --app-dir backend --port 8000

# 2. 前端（另开终端，带热更新，访问 http://127.0.0.1:5173）
cd frontend
npm install
npm run dev
```

生产构建：`cd frontend && npm run build`，之后直接访问 `http://127.0.0.1:8000` 即可。

## 使用说明

1. 粘贴链接（B 站、YouTube、抖音、腾讯视频、X 等），点击「解析」或按回车。
2. 预览卡片中选择「视频 + 音频」或「仅音频」，再选择清晰度 / 音频格式。
3. 点击「开始下载」，任务进入下方队列，可实时查看进度、速度、剩余时间。
4. 完成后可「打开文件夹」或「保存到本机」。
5. 播放列表 / 多 P 链接会弹出选择面板，勾选条目并设定画质上限后批量加入队列。

### Cookies（需要登录的内容）

- **cookies.txt**：使用浏览器扩展（如 “Get cookies.txt LOCALLY”）导出 Netscape 格式文件，
  在「设置 → Cookies → cookies.txt」中粘贴或上传，点击「保存 Cookies」。
- **读取浏览器**：选择「读取浏览器」并指定浏览器，需先关闭该浏览器再重试。
- 典型场景：B 站 1080P+ / 4K / 大会员视频、YouTube 年龄限制或会员内容。

> 注意：Cookies 等于账号凭证，仅保存在本机 `data/cookies.txt`，请勿分享。

### 代理

在「设置 → 网络代理」填入 `http://127.0.0.1:7890` 或 `socks5://127.0.0.1:7891`，保存后对后续任务生效。

## 常见问题

| 现象 | 排查 |
| --- | --- |
| 提示「未检测到 FFmpeg」 | 安装 FFmpeg 并重启应用，或在设置中填写路径；`GET /api/health` 可查看检测结果 |
| 403 / 需要登录 | 在设置中导入 Cookies 后重试；部分内容即使登录也无法下载 |
| 视频不可用 / 地区限制 | 配置代理后重试 |
| 下载速度慢 | 受平台限速影响；可减少同时下载数量（默认 2） |
| 封面不显示 | 已通过后端 `/api/thumbnail` 代理；若仍失败会显示占位图 |
| 保存目录无权限 | 在设置中更换到可写目录（如用户目录下的 Videos） |

**请遵守各平台服务条款与版权规定，仅下载你有权保存的内容。**

## API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | yt-dlp / FFmpeg 检测 |
| POST | `/api/parse` | 解析链接，返回视频或播放列表信息 |
| GET | `/api/jobs` | 任务列表（含进度、速度、状态） |
| POST | `/api/jobs` | 创建下载任务 |
| POST | `/api/jobs/{id}/cancel` | 取消任务 |
| DELETE | `/api/jobs/{id}` | 删除任务记录 |
| GET | `/api/jobs/{id}/file` | 下载完成的文件（浏览器另存） |
| POST | `/api/jobs/{id}/open-folder` | 打开文件所在文件夹 |
| GET / PUT | `/api/settings` | 读取 / 更新设置 |
| POST | `/api/settings/cookies` | 保存 cookies.txt 内容 |
| POST | `/api/settings/open-dir` | 打开保存目录 |
| GET | `/api/thumbnail?url=` | 封面代理（绕过防盗链） |

## 技术说明

- 后端通过 `yt_dlp.YoutubeDL` Python API 解析与下载，进度钩子把 `downloaded_bytes / total_bytes / speed / eta` 写入任务状态；
  视频+音频分离流按 88% / 7% / 5% 加权显示整体进度，`postprocessor_hooks` 标记「合并中」。
- 队列使用 `queue.Queue` + 2 个守护线程，取消通过 `DownloadCancelled` 在钩子中中断。
- 前端每 1 秒轮询 `/api/jobs`，避免 SSE/WebSocket 带来的重连复杂度。
- 设置、Cookies、历史记录只保存在本地 `data/` 目录，不会上传。
