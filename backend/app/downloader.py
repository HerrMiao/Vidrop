from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any, Optional

import yt_dlp

from .config import COOKIES_PATH, ROOT

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

SIZE_LIMIT = 500


def ytdlp_version() -> str:
    return getattr(yt_dlp.version, "__version__", "unknown")


def ffmpeg_path(cfg: dict[str, Any]) -> str:
    """Resolve a usable ffmpeg executable (settings value, dir or PATH)."""
    custom = (cfg.get("ffmpeg_path") or "").strip()
    if custom:
        path = Path(custom).expanduser()
        if path.is_dir():
            for name in ("ffmpeg.exe", "ffmpeg"):
                candidate = path / name
                if candidate.exists():
                    return str(candidate)
        elif path.exists():
            return str(path)

    bundled = ROOT / "tools" / "ffmpeg" / "bin"
    for name in ("ffmpeg.exe", "ffmpeg"):
        candidate = bundled / name
        if candidate.exists():
            return str(candidate)

    return shutil.which("ffmpeg") or ""


def base_opts(cfg: dict[str, Any]) -> dict[str, Any]:
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "socket_timeout": 25,
        "retries": 3,
        "fragment_retries": 5,
        "windowsfilenames": True,
        "overwrites": False,
        "continuedl": True,
        "http_headers": {"User-Agent": USER_AGENT},
    }
    proxy = (cfg.get("proxy") or "").strip()
    if proxy:
        opts["proxy"] = proxy

    mode = cfg.get("cookies_mode")
    if mode == "file" and COOKIES_PATH.exists():
        opts["cookiefile"] = str(COOKIES_PATH)
    elif mode == "browser":
        opts["cookiesfrombrowser"] = (cfg.get("cookies_browser") or "chrome",)

    ffmpeg = ffmpeg_path(cfg)
    if ffmpeg:
        opts["ffmpeg_location"] = ffmpeg
    return opts


def build_format_selector(height: Optional[int]) -> str:
    if not height:
        return "bv*+ba/b"
    try:
        cap = int(height)
    except (TypeError, ValueError):
        return "bv*+ba/b"
    return (
        f"bv*[height<={cap}][ext=mp4]+ba[ext=m4a]/"
        f"bv*[height<={cap}]+ba/"
        f"b[height<={cap}]/bv*+ba/b"
    )


def select_format(info: dict[str, Any], height: Optional[int]) -> tuple[str, Optional[int]]:
    """Pick a concrete format id for the requested height.

    Returns (format_spec, actual_height). Unlike a pure format selector this
    works on the real format list, so it never silently falls back to the
    highest resolution when a platform lacks audio-only or muxed variants.
    """
    formats = info.get("formats") or []
    if not formats:
        return "", None

    def score(fmt: dict[str, Any]) -> tuple[float, float, int]:
        return (
            float(fmt.get("height") or 0),
            float(fmt.get("tbr") or 0),
            1 if fmt.get("ext") == "mp4" else 0,
        )

    videos = [f for f in formats if f.get("vcodec") not in (None, "none")]
    muxed = [
        f for f in videos if f.get("acodec") not in (None, "none") and f.get("height")
    ]
    video_only = [f for f in videos if f.get("acodec") in (None, "none") and f.get("height")]
    audios = [
        f
        for f in formats
        if f.get("vcodec") in (None, "none") and f.get("acodec") not in (None, "none")
    ]

    cap = int(height) if height else None

    def pick(pool: list[dict[str, Any]]) -> Optional[dict[str, Any]]:
        if not pool:
            return None
        if not cap:
            return max(pool, key=score)
        below = [f for f in pool if int(f["height"]) <= cap]
        if below:
            # 请求的清晰度可用时取 ≤ 目标中的最高档
            return max(below, key=score)
        # 平台没有该档位时取最接近（最小）的一档，而不是最高档
        return min(pool, key=score)

    chosen = pick(muxed)
    if chosen:
        return str(chosen["format_id"]), int(chosen["height"])

    chosen = pick(video_only)
    if chosen:
        if audios:
            best_audio = max(
                audios, key=lambda f: (float(f.get("abr") or 0), float(f.get("tbr") or 0))
            )
            return f"{chosen['format_id']}+{best_audio['format_id']}", int(chosen["height"])
        # 没有独立音轨时放弃该档位，避免下载出无声视频
        if muxed:
            best = max(muxed, key=score)
            return str(best["format_id"]), int(best.get("height") or 0) or None
        return str(chosen["format_id"]), int(chosen["height"])

    if videos:
        best = max(videos, key=score)
        return str(best["format_id"]), int(best.get("height") or 0) or None
    return "", None


def _thumbnail(info: dict[str, Any]) -> str:
    thumb = info.get("thumbnail")
    if thumb:
        return thumb
    thumbs = info.get("thumbnails") or []
    if thumbs:
        return (thumbs[-1] or {}).get("url") or ""
    return ""


def _estimate_size(fmt: Optional[dict[str, Any]], duration: float) -> int:
    if not fmt:
        return 0
    size = fmt.get("filesize") or fmt.get("filesize_approx")
    if not size:
        tbr = fmt.get("tbr") or fmt.get("abr")
        if tbr and duration:
            size = int(float(tbr) * 1000 / 8 * float(duration))
    return int(size or 0)


def _quality_label(height: int, fps: Optional[float]) -> str:
    if height >= 4320:
        base = "8K"
    elif height >= 2160:
        base = "4K"
    elif height >= 1440:
        base = "2K"
    else:
        base = f"{int(height)}p"
    if fps and float(fps) >= 50:
        base += f"{int(round(float(fps)))}"
    return base


def _extract_qualities(info: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    formats = info.get("formats") or []
    duration = float(info.get("duration") or 0)

    audio_formats = [
        f
        for f in formats
        if f.get("vcodec") in (None, "none") and f.get("acodec") not in (None, "none")
    ]
    best_audio = max(
        audio_formats,
        key=lambda f: (f.get("abr") or 0, f.get("tbr") or 0, f.get("filesize") or 0),
        default=None,
    )
    best_audio_size = _estimate_size(best_audio, duration)

    best_by_height: dict[int, dict[str, Any]] = {}
    for fmt in formats:
        height = fmt.get("height")
        if not height or fmt.get("vcodec") in (None, "none"):
            continue
        height = int(height)
        score = (
            float(fmt.get("tbr") or 0),
            float(fmt.get("fps") or 0),
            1 if fmt.get("ext") == "mp4" else 0,
        )
        current = best_by_height.get(height)
        if current is None:
            best_by_height[height] = fmt
            continue
        current_score = (
            float(current.get("tbr") or 0),
            float(current.get("fps") or 0),
            1 if current.get("ext") == "mp4" else 0,
        )
        if score > current_score:
            best_by_height[height] = fmt

    qualities: list[dict[str, Any]] = []
    for height in sorted(best_by_height, reverse=True):
        fmt = best_by_height[height]
        size = _estimate_size(fmt, duration)
        video_only = fmt.get("acodec") in (None, "none")
        if video_only:
            size += best_audio_size
        fps = fmt.get("fps")
        qualities.append(
            {
                "height": height,
                "label": _quality_label(height, fps),
                "fps": int(round(float(fps))) if fps else None,
                "ext": fmt.get("ext") or "mp4",
                "codec": fmt.get("vcodec") if fmt.get("vcodec") != "none" else "",
                "size": size,
                "has_audio": not video_only,
            }
        )

    audio_meta = {
        "size": best_audio_size,
        "abr": int(round(float(best_audio.get("abr")))) if best_audio and best_audio.get("abr") else None,
        "ext": (best_audio or {}).get("ext") or "m4a",
    }
    return qualities, audio_meta


def _video_payload(info: dict[str, Any], url: str) -> dict[str, Any]:
    qualities, audio = _extract_qualities(info)
    return {
        "kind": "video",
        "id": info.get("id") or "",
        "url": info.get("webpage_url") or url,
        "title": info.get("title") or "未命名视频",
        "thumbnail": _thumbnail(info),
        "duration": int(float(info.get("duration") or 0)),
        "uploader": info.get("uploader")
        or info.get("channel")
        or info.get("creator")
        or info.get("uploader_id")
        or "",
        "extractor": info.get("extractor_key") or info.get("extractor") or "",
        "qualities": qualities,
        "audio": audio,
    }


def _playlist_payload(info: dict[str, Any], url: str) -> dict[str, Any]:
    entries: list[dict[str, Any]] = []
    for index, entry in enumerate(info.get("entries") or [], start=1):
        if not entry:
            continue
        entry_url = entry.get("url") or entry.get("webpage_url") or ""
        if entry_url and not entry_url.startswith("http"):
            entry_url = ""
        entries.append(
            {
                "index": index,
                "id": entry.get("id") or "",
                "title": entry.get("title") or f"第 {index} 集",
                "url": entry_url,
                "duration": int(float(entry.get("duration") or 0)),
                "thumbnail": _thumbnail(entry),
            }
        )
        if len(entries) >= SIZE_LIMIT:
            break

    return {
        "kind": "playlist",
        "url": info.get("webpage_url") or url,
        "title": info.get("title") or "播放列表",
        "thumbnail": _thumbnail(info),
        "uploader": info.get("uploader") or info.get("channel") or "",
        "extractor": info.get("extractor_key") or info.get("extractor") or "",
        "count": len(entries),
        "entries": entries,
    }


def parse_url(url: str, cfg: dict[str, Any]) -> dict[str, Any]:
    opts = base_opts(cfg)
    opts.update({"skip_download": True, "extract_flat": "in_playlist"})
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False)
    if not isinstance(info, dict):
        raise ValueError("无法解析该链接，请确认链接是否有效。")
    if info.get("_type") == "playlist" or (info.get("entries") and not info.get("formats")):
        return _playlist_payload(info, url)
    return _video_payload(info, url)


ERROR_HINTS: list[tuple[str, str]] = [
    ("ffmpeg", "未检测到 FFmpeg，无法合并音视频或转码。请安装 FFmpeg 后重试。"),
    ("Permission", "没有权限写入保存目录，请在设置中更换保存位置或检查目录权限。"),
    ("Errno 13", "没有权限写入保存目录，请在设置中更换保存位置或检查目录权限。"),
    ("拒绝访问", "没有权限写入保存目录，请在设置中更换保存位置或检查目录权限。"),
    ("Fresh cookies", "抖音需要有效的浏览器 Cookies：请在设置中选择「从浏览器读取 → Chrome/Edge」，或粘贴 Netscape 格式的 cookies.txt。"),
    ("cookies (not necessarily logged in)", "该平台需要有效的 Cookies：请在设置中选择「从浏览器读取」。"),
    ("douyin.com/jingxuan", "抖音「精选」频道页不支持解析，请粘贴具体视频页面地址（形如 douyin.com/video/74xxxxx）。"),
    ("douyin.com/discover", "抖音「发现」频道页不支持解析，请粘贴具体视频页面地址（形如 douyin.com/video/74xxxxx）。"),
    ("douyin.com/following", "抖音「关注」频道页不支持解析，请粘贴具体视频页面地址。"),
    ("bilibili.com/", "B 站首页不支持解析，请粘贴具体视频页面地址（形如 bilibili.com/video/BV…）。"),
    ("Unsupported URL", "暂不支持该类页面，请粘贴具体视频链接（如 douyin.com/video/…、bilibili.com/video/…、youtube.com/watch…）。"),
    ("HTTP Error 403", "访问被拒绝（403）。该视频可能需要登录，请在设置中导入 Cookies。"),
    ("HTTP Error 404", "视频不存在或已被删除（404）。"),
    ("HTTP Error 429", "请求过于频繁（429），请稍后再试或配置代理。"),
    ("Sign in to confirm", "该视频需要登录验证，请在设置中导入浏览器 Cookies。"),
    ("log in", "该资源需要登录，请在设置中导入 Cookies 后重试。"),
    ("login", "该资源需要登录，请在设置中导入 Cookies 后重试。"),
    ("Private video", "这是私密视频，无法下载。"),
    ("Video unavailable", "视频不可用，可能已被删除或存在地区限制。"),
    ("not available in your country", "该视频在当前地区不可用，请尝试配置代理。"),
    ("Unavailable video", "视频不可用，可能已被删除或存在地区限制。"),
    ("Connection to", "无法连接到目标网站。若在国内访问 YouTube/X 等海外平台，请在设置中配置代理（HTTP 或 SOCKS5）。"),
    ("ConnectTimeout", "无法连接到目标网站。若在国内访问 YouTube/X 等海外平台，请在设置中配置代理（HTTP 或 SOCKS5）。"),
    ("timed out", "网络连接超时，请检查网络连接；若访问海外平台请配置代理。"),
    ("Temporary failure", "网络解析失败，请检查网络或代理设置。"),
    ("Proxy", "代理配置有误，请在设置中检查代理地址。"),
    ("Requested format is not available", "所选清晰度不可用，请重新解析后选择其他清晰度。"),
    ("Unable to download webpage", "无法访问视频页面，请检查网络或代理设置。"),
    ("Video is DRM", "该视频受 DRM 保护，无法下载。"),
]

_PREFIX_RE = r"^(ERROR:\s*)?(\[[^\]]+\]\s*)?"


def friendly_error(raw: str) -> str:
    message = (raw or "").strip()
    for needle, hint in ERROR_HINTS:
        if needle.lower() in message.lower():
            return hint
    # Strip noisy prefixes like "ERROR: [bilibili] 12345:"
    import re

    cleaned = re.sub(_PREFIX_RE, "", message).strip()
    if len(cleaned) > 220:
        cleaned = cleaned[:220] + "…"
    return cleaned or "下载失败，请稍后重试。"
