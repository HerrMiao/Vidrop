from __future__ import annotations

import logging
import mimetypes
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Literal, Optional
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response
from pydantic import BaseModel

from .config import COOKIES_PATH, DATA_DIR, ROOT, store
from .downloader import USER_AGENT, ffmpeg_path, friendly_error, parse_url, ytdlp_version
from .jobs import JobManager

DIST_DIR = ROOT / "frontend" / "dist"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

app = FastAPI(title="Vidrop API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

manager = JobManager(store, workers=2)


# ------------------------------------------------------------------ schemas
class ParseRequest(BaseModel):
    url: str


class JobRequest(BaseModel):
    url: str
    title: str = ""
    thumbnail: str = ""
    extractor: str = ""
    media_type: Literal["video", "audio"] = "video"
    height: Optional[int] = None
    audio_format: Literal["mp3", "m4a"] = "mp3"


class SettingsPayload(BaseModel):
    download_dir: Optional[str] = None
    proxy: Optional[str] = None
    cookies_mode: Optional[Literal["none", "file", "browser"]] = None
    cookies_browser: Optional[str] = None
    ffmpeg_path: Optional[str] = None


class CookiesPayload(BaseModel):
    content: str


def _ensure_url(url: str) -> str:
    url = (url or "").strip()
    if not url:
        raise HTTPException(status_code=400, detail="请输入视频链接")
    if not url.lower().startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="链接格式不正确，请粘贴以 http(s):// 开头的地址")
    return url


def _settings_payload() -> dict[str, Any]:
    cfg = store.get()
    cookies_exists = COOKIES_PATH.exists()
    ffmpeg = ffmpeg_path(cfg)
    cfg.update(
        {
            "cookies_exists": cookies_exists,
            "cookies_size": COOKIES_PATH.stat().st_size if cookies_exists else 0,
            "ffmpeg_available": bool(ffmpeg),
            "ffmpeg_resolved": ffmpeg,
            "ytdlp_version": ytdlp_version(),
            "data_dir": str(DATA_DIR),
            "can_reveal": _can_reveal(),
        }
    )
    return cfg


# --------------------------------------------------------------------- api
@app.get("/api/health")
def health() -> dict[str, Any]:
    cfg = store.get()
    ffmpeg = ffmpeg_path(cfg)
    return {
        "ok": True,
        "yt_dlp": ytdlp_version(),
        "ffmpeg": bool(ffmpeg),
        "ffmpeg_path": ffmpeg,
        "download_dir": cfg["download_dir"],
        "can_reveal": _can_reveal(),
    }


PARSE_TIMEOUT = 45


@app.post("/api/parse")
async def parse(req: ParseRequest) -> dict[str, Any]:
    import asyncio

    from starlette.concurrency import run_in_threadpool

    url = _ensure_url(req.url)
    try:
        return await asyncio.wait_for(
            run_in_threadpool(parse_url, url, store.get()),
            timeout=PARSE_TIMEOUT,
        )
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=400,
            detail=f"解析超时（>{PARSE_TIMEOUT}s），网络连接可能不稳定；若访问 YouTube/X 等海外平台请在设置中配置代理。",
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=friendly_error(str(exc))) from exc


@app.get("/api/jobs")
def list_jobs() -> dict[str, Any]:
    return {"jobs": manager.list()}


@app.post("/api/jobs")
def create_job(req: JobRequest) -> dict[str, Any]:
    url = _ensure_url(req.url)
    return manager.submit(
        url=url,
        title=req.title,
        thumbnail=req.thumbnail,
        extractor=req.extractor,
        media_type=req.media_type,
        height=req.height,
        audio_format=req.audio_format,
    )


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str) -> dict[str, Any]:
    job = manager.cancel(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="任务不存在")
    return job


@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: str) -> dict[str, Any]:
    if not manager.remove(job_id):
        raise HTTPException(status_code=404, detail="任务不存在")
    return {"ok": True}


@app.get("/api/jobs/{job_id}/file")
def job_file(job_id: str) -> FileResponse:
    job = manager.get(job_id)
    if job is None or not job.filepath:
        raise HTTPException(status_code=404, detail="文件尚未生成")
    path = Path(job.filepath)
    if not path.exists():
        raise HTTPException(status_code=404, detail="文件已被移动或删除")
    media_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return FileResponse(path, filename=path.name, media_type=media_type)


def _can_reveal() -> bool:
    """Whether this host can open a file manager window (desktop session)."""
    if sys.platform in ("win32", "darwin"):
        return True
    return bool(shutil.which("xdg-open"))


def _reveal(path: Path) -> None:
    if sys.platform == "win32":
        if path.exists():
            subprocess.Popen(f'explorer /select,"{path}"')  # noqa: S602
        else:
            target = path.parent if path.parent.exists() else ROOT
            os.startfile(str(target))  # noqa: S606
    elif sys.platform == "darwin":
        args = ["open", "-R", str(path)] if path.exists() else ["open", str(path.parent)]
        subprocess.run(args, check=False)
    else:
        opener = shutil.which("xdg-open")
        if not opener:
            raise RuntimeError(
                "当前为服务器环境（无桌面），无法打开文件夹；请点击任务卡片上的「保存到本机」把文件下载到你的电脑。"
            )
        subprocess.run([opener, str(path.parent)], check=False)


@app.post("/api/jobs/{job_id}/open-folder")
def open_job_folder(job_id: str) -> dict[str, Any]:
    job = manager.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="任务不存在")
    target = Path(job.filepath) if job.filepath else Path(store.get()["download_dir"])
    try:
        _reveal(target)
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"无法打开文件夹：{exc}") from exc
    return {"ok": True, "path": str(target)}


@app.get("/api/settings")
def get_settings() -> dict[str, Any]:
    return _settings_payload()


@app.put("/api/settings")
def update_settings(payload: SettingsPayload) -> dict[str, Any]:
    patch = payload.model_dump(exclude_none=True)
    try:
        store.update(patch)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _settings_payload()


@app.post("/api/settings/cookies")
def save_cookies(payload: CookiesPayload) -> dict[str, Any]:
    content = (payload.content or "").strip()
    if len(content) < 20:
        raise HTTPException(status_code=400, detail="Cookies 内容过短，请粘贴完整的 Netscape 格式 cookies")
    if "\t" not in content and ".bilibili.com" not in content and "youtube.com" not in content:
        raise HTTPException(
            status_code=400,
            detail="Cookies 格式不正确，请使用浏览器扩展导出的 Netscape cookies.txt",
        )
    COOKIES_PATH.write_text(content + "\n", "utf-8")
    store.update({"cookies_mode": "file"})
    return _settings_payload()


@app.post("/api/settings/open-dir")
def open_download_dir() -> dict[str, Any]:
    directory = Path(store.get()["download_dir"])
    try:
        directory.mkdir(parents=True, exist_ok=True)
        _reveal(directory)
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"无法打开文件夹：{exc}") from exc
    return {"ok": True, "path": str(directory)}


@app.get("/api/thumbnail")
def thumbnail(url: str) -> Response:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(status_code=400, detail="无效的图片地址")
    host = parsed.hostname
    if "hdslb" in host or "bilibili" in host:
        referer = "https://www.bilibili.com/"
    elif "douyin" in host or "byteimg" in host:
        referer = "https://www.douyin.com/"
    else:
        referer = f"https://{host}/"
    request = Request(url, headers={"User-Agent": USER_AGENT, "Referer": referer})
    try:
        with urlopen(request, timeout=15) as resp:  # noqa: S310
            data = resp.read(8 * 1024 * 1024)
            content_type = resp.headers.get("Content-Type", "image/jpeg")
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"封面加载失败：{exc}") from exc
    return Response(
        content=data,
        media_type=content_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )


# ------------------------------------------------------------------------- spa
def _index_response() -> Response:
    index = DIST_DIR / "index.html"
    if index.exists():
        return FileResponse(index)
    return HTMLResponse(
        "<div style='font-family:system-ui;padding:48px;max-width:640px;margin:0 auto'>"
        "<h2>Vidrop 后端已启动</h2>"
        "<p>前端尚未构建。请执行 <code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code>，"
        "然后刷新本页面；或使用 <code>npm run dev</code> 访问 5173 端口。</p>"
        "</div>"
    )


@app.get("/")
def index() -> Response:
    return _index_response()


@app.get("/{full_path:path}")
def spa_fallback(full_path: str) -> Response:
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not Found")
    candidate = (DIST_DIR / full_path).resolve()
    try:
        inside = DIST_DIR.resolve() in candidate.parents
    except OSError:
        inside = False
    if inside and candidate.is_file():
        return FileResponse(candidate)
    return _index_response()
