from __future__ import annotations

import json
import logging
import queue
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

import yt_dlp
from yt_dlp.utils import DownloadCancelled

from .config import HISTORY_PATH, SettingsStore
from .downloader import base_opts, build_format_selector, friendly_error, select_format

TERMINAL_STATES = {"completed", "error", "canceled"}
ACTIVE_STATES = {"queued", "preparing", "downloading", "merging"}
MAX_HISTORY = 120

logger = logging.getLogger("vidrop.jobs")


def _with_label(template: str, label: str) -> str:
    """Insert the quality label (360p / mp3 ...) before the extension."""
    if not label:
        return template
    suffix = f" ({label})"
    marker = ".%(ext)s"
    if marker in template:
        head, _, tail = template.rpartition(marker)
        return f"{head}{suffix}{marker}{tail}"
    return f"{template}{suffix}"


@dataclass
class Job:
    id: str
    url: str
    title: str = ""
    thumbnail: str = ""
    extractor: str = ""
    media_type: str = "video"  # video | audio
    height: Optional[int] = None
    audio_format: str = "mp3"
    format_id: str = ""
    state: str = "queued"
    progress: float = 0.0
    speed: Optional[float] = None
    eta: Optional[int] = None
    downloaded_bytes: int = 0
    total_bytes: int = 0
    filepath: str = ""
    error: str = ""
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    _cancel: threading.Event = field(default_factory=threading.Event, repr=False)
    _phase: int = field(default=0, repr=False)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "url": self.url,
            "title": self.title,
            "thumbnail": self.thumbnail,
            "extractor": self.extractor,
            "media_type": self.media_type,
            "height": self.height,
            "audio_format": self.audio_format,
            "format_id": self.format_id,
            "state": self.state,
            "progress": round(float(self.progress or 0), 2),
            "speed": self.speed,
            "eta": self.eta,
            "downloaded_bytes": self.downloaded_bytes,
            "total_bytes": self.total_bytes,
            "filepath": self.filepath,
            "filename": Path(self.filepath).name if self.filepath else "",
            "error": self.error,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }


class JobManager:
    def __init__(self, settings: SettingsStore, workers: int = 2) -> None:
        self.settings = settings
        self._jobs: dict[str, Job] = {}
        self._lock = threading.RLock()
        self._queue: "queue.Queue[Job]" = queue.Queue()
        self._persist_lock = threading.Lock()
        self._last_persist = 0.0
        self._load_history()
        for index in range(max(1, workers)):
            threading.Thread(target=self._worker, name=f"dl-worker-{index + 1}", daemon=True).start()

    # ------------------------------------------------------------------ storage
    def _load_history(self) -> None:
        if not HISTORY_PATH.exists():
            return
        try:
            raw = json.loads(HISTORY_PATH.read_text("utf-8"))
        except (json.JSONDecodeError, OSError):
            return
        if not isinstance(raw, list):
            return
        allowed = {f for f in Job.__dataclass_fields__ if not f.startswith("_")}
        for item in raw[:MAX_HISTORY]:
            if not isinstance(item, dict) or "id" not in item or "url" not in item:
                continue
            data = {k: v for k, v in item.items() if k in allowed}
            try:
                job = Job(**data)
            except TypeError:
                continue
            if job.state not in TERMINAL_STATES:
                job.state = "error"
                job.error = "应用重启，任务已中断，请重新下载。"
                job.speed = None
                job.eta = None
            if job.filepath and not Path(job.filepath).exists():
                job.filepath = ""
            self._jobs[job.id] = job

    def _persist(self, force: bool = False) -> None:
        now = time.time()
        if not force and now - self._last_persist < 2.0:
            return
        self._last_persist = now
        with self._persist_lock:
            with self._lock:
                items = [job.to_dict() for job in self._jobs.values()]
            items.sort(key=lambda j: j["created_at"], reverse=True)
            try:
                HISTORY_PATH.write_text(
                    json.dumps(items[:MAX_HISTORY], ensure_ascii=False, indent=1), "utf-8"
                )
            except OSError:
                pass

    # --------------------------------------------------------------------- api
    def list(self) -> list[dict[str, Any]]:
        with self._lock:
            items = [job.to_dict() for job in self._jobs.values()]
        items.sort(key=lambda j: j["created_at"], reverse=True)
        return items

    def get(self, job_id: str) -> Optional[Job]:
        with self._lock:
            return self._jobs.get(job_id)

    def submit(
        self,
        url: str,
        title: str = "",
        thumbnail: str = "",
        extractor: str = "",
        media_type: str = "video",
        height: Optional[int] = None,
        audio_format: str = "mp3",
    ) -> dict[str, Any]:
        job = Job(
            id=uuid.uuid4().hex[:12],
            url=url,
            title=title or url,
            thumbnail=thumbnail,
            extractor=extractor,
            media_type="audio" if media_type == "audio" else "video",
            height=int(height) if height else None,
            audio_format="m4a" if audio_format == "m4a" else "mp3",
        )
        with self._lock:
            self._jobs[job.id] = job
        self._persist(force=True)
        self._queue.put(job)
        return job.to_dict()

    def cancel(self, job_id: str) -> Optional[dict[str, Any]]:
        job = self.get(job_id)
        if job is None:
            return None
        job._cancel.set()
        if job.state in ("queued", "preparing"):
            with self._lock:
                job.state = "canceled"
                job.speed = None
                job.eta = None
                job.updated_at = time.time()
            self._persist(force=True)
        return job.to_dict()

    def remove(self, job_id: str) -> bool:
        job = self.get(job_id)
        if job is None:
            return False
        job._cancel.set()
        with self._lock:
            self._jobs.pop(job_id, None)
        self._persist(force=True)
        return True

    # ------------------------------------------------------------------ worker
    def _worker(self) -> None:
        while True:
            job = self._queue.get()
            try:
                if job._cancel.is_set() or job.state != "queued":
                    continue
                self._run(job)
            except Exception:  # noqa: BLE001 - never let a worker die
                pass
            finally:
                self._queue.task_done()

    def _run(self, job: Job) -> None:
        with self._lock:
            if job.state != "queued":
                return
            job.state = "preparing"
            job.updated_at = time.time()
        self._persist(force=True)

        cfg = self.settings.get()
        try:
            self._download(job, cfg)
        except (DownloadCancelled, yt_dlp.utils.DownloadError) as exc:
            self._finish_failure(job, exc)
        except Exception as exc:  # noqa: BLE001
            self._finish_failure(job, exc)
        finally:
            self._persist(force=True)

    def _finish_failure(self, job: Job, exc: BaseException) -> None:
        with self._lock:
            job.speed = None
            job.eta = None
            job.updated_at = time.time()
            if job._cancel.is_set():
                job.state = "canceled"
                job.error = ""
            else:
                job.state = "error"
                job.error = friendly_error(str(exc))
            job.progress = 0.0

    def _download(self, job: Job, cfg: dict[str, Any]) -> None:
        started = time.time()
        out_dir = Path(cfg["download_dir"]).expanduser()
        out_dir.mkdir(parents=True, exist_ok=True)

        opts = base_opts(cfg)
        info: dict[str, Any] = {}
        if job.media_type == "audio":
            opts["format"] = "bestaudio/best"
            opts["postprocessors"] = [
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": job.audio_format,
                    "preferredquality": "192" if job.audio_format == "mp3" else "0",
                }
            ]
            label = job.audio_format
        else:
            spec, info = self._probe_stream(job, cfg)
            opts["format"] = spec
            opts["merge_output_format"] = "mp4"
            label = f"{job.height}p" if job.height else ""

        template = cfg.get("filename_template") or "%(title).100B [%(id)s].%(ext)s"
        template = _with_label(template, label)
        outtmpl = str(out_dir / template)
        opts.update(
            {
                "outtmpl": outtmpl,
                # 同名文件直接覆盖，不复用旧文件
                "overwrites": True,
                "noplaylist": True,
                "progress_hooks": [lambda d: self._on_progress(job, d)],
                "postprocessor_hooks": [lambda d: self._on_postprocess(job, d)],
                "concurrent_fragment_downloads": 4,
            }
        )

        video_id = str(info.get("id") or "")
        if job.media_type == "video" and video_id and label:
            self._purge_stale(out_dir, video_id, label)
        logger.info(
            "job %s start: format=%s height=%s outtmpl=%s",
            job.id,
            opts["format"],
            job.height,
            outtmpl,
        )

        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(job.url, download=True) or info

        video_id = str((info or {}).get("id") or video_id)
        title = (info or {}).get("title")
        with self._lock:
            if title:
                job.title = title
            if job.media_type == "video" and isinstance(info, dict) and info.get("height"):
                job.height = int(info["height"])
            if job._cancel.is_set():
                job.state = "canceled"
                job.updated_at = time.time()
                return
            if not job.filepath:
                job.filepath = self._guess_file(out_dir, video_id, label, started)
            if job.filepath and Path(job.filepath).exists():
                job.total_bytes = Path(job.filepath).stat().st_size
                job.downloaded_bytes = job.total_bytes
            job.state = "completed"
            job.progress = 100.0
            job.speed = None
            job.eta = None
            job.error = ""
            job.updated_at = time.time()
            logger.info(
                "job %s done: format=%s file=%s size=%s",
                job.id,
                job.format_id,
                job.filepath,
                job.total_bytes,
            )

    def _probe_stream(self, job: Job, cfg: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        """按真实格式列表精确挑选目标清晰度，失败时退回通用选择器。"""
        try:
            probe_opts = base_opts(cfg)
            probe_opts.update({"skip_download": True, "noplaylist": True})
            with yt_dlp.YoutubeDL(probe_opts) as probe:
                info = probe.extract_info(job.url, download=False)
            if isinstance(info, dict):
                spec, actual = select_format(info, job.height)
                if spec:
                    with self._lock:
                        if actual:
                            job.height = actual
                        job.format_id = spec
                    return spec, info
        except Exception as exc:  # noqa: BLE001
            logger.warning("job %s probe failed: %s", job.id, exc)
        return build_format_selector(job.height), {}

    def _purge_stale(self, out_dir: Path, video_id: str, label: str) -> None:
        """删除同视频、同清晰度的旧文件，确保本次下载结果生效。"""
        stem = f"[{video_id}] ({label})"
        try:
            for path in out_dir.iterdir():
                if not path.is_file() or stem not in path.name:
                    continue
                if path.suffix in {".part", ".ytdl", ".temp"}:
                    continue
                try:
                    path.unlink()
                    logger.info("removed stale file: %s", path.name)
                except OSError:
                    pass
        except OSError:
            pass

    def _guess_file(self, out_dir: Path, video_id: str, label: str, since: float) -> str:
        if not out_dir.exists():
            return ""
        candidates: list[Path] = []
        try:
            for path in out_dir.iterdir():
                if not path.is_file() or path.name.endswith((".part", ".ytdl", ".temp")):
                    continue
                if video_id and f"[{video_id}]" not in path.name:
                    continue
                if label and f"({label})" not in path.name:
                    continue
                try:
                    if path.stat().st_mtime < since - 5:
                        continue
                except OSError:
                    continue
                candidates.append(path)
        except OSError:
            return ""
        if not candidates:
            return ""
        candidates.sort(key=lambda p: p.stat().st_mtime, reverse=True)
        return str(candidates[0])

    # ------------------------------------------------------------------- hooks
    def _on_progress(self, job: Job, data: dict[str, Any]) -> None:
        if job._cancel.is_set():
            raise DownloadCancelled()
        status = data.get("status")
        info = data.get("info_dict") or {}
        now = time.time()

        if status == "downloading":
            total = data.get("total_bytes") or data.get("total_bytes_estimate") or 0
            done = data.get("downloaded_bytes") or 0
            fraction = (done / total) if total else 0.0
            multi = bool(info.get("requested_formats"))
            if multi:
                # video stream first (0-88%), then audio stream (88-95%)
                if job._phase <= 0:
                    percent = 88.0 * fraction
                else:
                    percent = 88.0 + 7.0 * fraction
            else:
                percent = 93.0 * fraction
            with self._lock:
                job.state = "downloading"
                job.progress = max(job.progress, min(percent, 98.5))
                job.speed = data.get("speed")
                job.eta = data.get("eta")
                job.downloaded_bytes = int(done or 0)
                job.total_bytes = int(total or 0)
                job.updated_at = now
            self._persist()
        elif status == "finished":
            with self._lock:
                job._phase += 1
                job.speed = None
                job.eta = 0
                if info.get("filepath"):
                    job.filepath = info["filepath"]
                job.progress = max(job.progress, 93.0)
                job.updated_at = now
            self._persist()

    def _on_postprocess(self, job: Job, data: dict[str, Any]) -> None:
        if job._cancel.is_set():
            raise DownloadCancelled()
        status = data.get("status")
        now = time.time()
        if status == "started":
            with self._lock:
                if job.state != "merging":
                    job.state = "merging"
                    job.progress = max(job.progress, 95.0)
                    job.speed = None
                    job.eta = None
                    job.updated_at = now
            self._persist(force=True)
        elif status == "finished":
            filepath = (data.get("info_dict") or {}).get("filepath")
            with self._lock:
                if filepath:
                    job.filepath = filepath
                job.progress = max(job.progress, 99.0)
                job.updated_at = now
