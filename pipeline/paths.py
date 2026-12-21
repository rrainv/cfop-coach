"""Where things live. Dev: the project folder. Frozen (PyInstaller) / desktop: bundled read-only data
next to the exe, writable user data in %APPDATA%/CFOPCoach (override with CFOP_HOME)."""
from __future__ import annotations

import os
import sys
from pathlib import Path


def bundle_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
    return Path(__file__).resolve().parent.parent


def user_dir() -> Path:
    if os.environ.get("CFOP_HOME"):
        p = Path(os.environ["CFOP_HOME"])
    elif getattr(sys, "frozen", False) or os.environ.get("CFOP_DESKTOP"):
        p = Path(os.environ.get("APPDATA", Path.home())) / "CFOPCoach"
    else:
        p = bundle_root() / "data"
    p.mkdir(parents=True, exist_ok=True)
    return p
