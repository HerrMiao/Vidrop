from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data"
CONFIG_PATH = DATA_DIR / "config.json"
COOKIES_PATH = DATA_DIR / "cookies.txt"
HISTORY_PATH = DATA_DIR / "history.json"

_LOCK = threading.RLock()

PROXY_RE = re.compile(r"^(https?|socks5h?)://[^\s/]+", re.IGNORECASE)


def _default_download_dir() -> str:
    env = os.environ.get("VIDROP_DOWNLOAD_DIR")
    if env:
        return env
    downloads = Path.home() / "Downloads"
    if downloads.exists():
        return str(downloads / "Videos")
    return str(Path.home() / "Videos")


DEFAULTS: dict[str, Any] = {
    "download_dir": _default_download_dir(),
    "proxy": "",
    "cookies_mode": "none",  # none | file | browser
    "cookies_browser": "chrome",
    "ffmpeg_path": "",
    "filename_template": "%(title).100B [%(id)s].%(ext)s",
}


class SettingsStore:
    """Small JSON-backed settings store living in ./data/config.json."""

    def __init__(self) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self._data: dict[str, Any] = dict(DEFAULTS)
        self._load()

    def _load(self) -> None:
        if not CONFIG_PATH.exists():
            return
        try:
            raw = json.loads(CONFIG_PATH.read_text("utf-8"))
        except (json.JSONDecodeError, OSError):
            return
        if isinstance(raw, dict):
            for key in DEFAULTS:
                value = raw.get(key)
                if isinstance(value, str):
                    self._data[key] = value

    def _save(self) -> None:
        tmp = CONFIG_PATH.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(self._data, ensure_ascii=False, indent=2), "utf-8")
        tmp.replace(CONFIG_PATH)

    def get(self) -> dict[str, Any]:
        with _LOCK:
            return dict(self._data)

    def update(self, patch: dict[str, Any]) -> dict[str, Any]:
        with _LOCK:
            for key, value in patch.items():
                if key not in DEFAULTS or value is None:
                    continue
                self._data[key] = str(value).strip()

            directory = Path(self._data["download_dir"]).expanduser()
            if not directory.is_absolute():
                directory = Path.home() / directory
            try:
                directory.mkdir(parents=True, exist_ok=True)
            except OSError as exc:
                raise ValueError(f"无法创建保存目录：{exc}") from exc
            self._data["download_dir"] = str(directory)

            proxy = self._data["proxy"]
            if proxy and not PROXY_RE.match(proxy):
                raise ValueError("代理地址格式不正确，示例：http://127.0.0.1:7890")

            if self._data["cookies_mode"] not in ("none", "file", "browser"):
                self._data["cookies_mode"] = "none"

            self._save()
            return dict(self._data)


store = SettingsStore()
