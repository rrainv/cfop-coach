"""No test may touch a real database: whatever a test file forgets, everything goes to a folder of its own.

Two nets. The defaults are pointed at temporary folders, and an audit hook stops the run if anything still opens,
moves or removes the real data: data/user.db and its profiles, or anything under %APPDATA%\\CFOPCoach."""
import os
import sys
import tempfile
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
_REAL_APPDATA = os.environ.get("APPDATA")


def _norm(path) -> str:
    return os.path.normcase(os.path.abspath(path))


_FILES = tuple(_norm(_ROOT / "data" / n) for n in ("user.db", "profiles.json", "errors.log", "backups.json", "before-reset-"))          # and -wal, .tmp and the like
_FOLDERS = tuple(_norm(p) for p in [_ROOT / "data" / "profiles", _ROOT / "data" / "backups", *([Path(_REAL_APPDATA) / "CFOPCoach"] if _REAL_APPDATA else [])])


def forbidden(path) -> bool:
    if isinstance(path, bytes):
        path = os.fsdecode(path)
    if not isinstance(path, (str, os.PathLike)):
        return False
    path = os.fspath(path)
    if path.startswith("file:"):
        path = path[5:].split("?")[0]
    p = _norm(path)
    return p.startswith(_FILES) or any(p == f or p.startswith(f + os.sep) for f in _FOLDERS)


def _guard(event: str, args) -> None:
    if event not in ("open", "sqlite3.connect", "os.rename", "os.remove", "os.mkdir", "os.rmdir", "os.truncate"):
        return
    for a in args[:2] if event == "os.rename" else args[:1]:
        if forbidden(a):
            raise RuntimeError(f"a test reached for real user data: {event} {a}")


sys.addaudithook(_guard)

os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
os.environ["APPDATA"] = tempfile.mkdtemp()                # the desktop and exe default, should a test set them
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
os.environ["CFOP_NO_BACKUP"] = "1"                        # no timer, and no backup of its own before a restore
if os.environ.get("CFOP_HOME") and forbidden(os.environ["CFOP_HOME"]):
    del os.environ["CFOP_HOME"]
