"""Open the window the way it was left."""
from __future__ import annotations

import ctypes
import json
from ctypes import wintypes

from pipeline.paths import user_dir

DEFAULT = {"width": 1280, "height": 860, "maximized": False}


def _file():
    return user_dir() / "window.json"


def load_window() -> dict:
    try:
        raw = json.loads(_file().read_text("utf-8"))
        return {"width": min(max(int(raw["width"]), 900), 7680), "height": min(max(int(raw["height"]), 600), 4320),
                "maximized": bool(raw["maximized"])}
    except (OSError, ValueError, KeyError, TypeError):
        return dict(DEFAULT)


def save_window(chrome) -> None:
    """Store the un-maximized size in logical pixels (what create_window expects). Never blocks closing."""
    try:
        hwnd = wintypes.HWND(chrome._hwnd)
        width, height = chrome._normal_size(chrome._hwnd)
        scale = (ctypes.windll.user32.GetDpiForWindow(hwnd) or 96) / 96
        data = {"width": round(width / scale), "height": round(height / scale), "maximized": bool(ctypes.windll.user32.IsZoomed(hwnd))}
        if width > 0 and height > 0:
            _file().write_text(json.dumps(data), "utf-8")
    except Exception:          # losing the window size must not stop the app from closing
        pass
