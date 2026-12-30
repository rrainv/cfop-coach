"""Self-update from the project's GitHub releases.

Reading a release: plain HTTPS first (works if the repository is public), otherwise through the GitHub CLI the user is
already signed into (the repository is private, and the app never stores a token). A download is only installed if it
matches the SHA-256 GitHub publishes for the asset. Windows can't overwrite a running exe but can rename it, so the
current file is moved aside, the new one takes its name, and the leftover is removed on the next start."""
from __future__ import annotations

import hashlib
import http.client
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.request
from pathlib import Path

from version import VERSION

REPO = "rrainv/cfop-coach"
ASSET = "CFOPCoach.exe"
_NO_WINDOW = 0x08000000 if os.name == "nt" else 0
_lock = threading.Lock()
state = {"ready": None}                        # version that has been installed and waits for a restart


class UpdateError(Exception):
    pass


MOVED = "Cubing Atlas was moved or renamed while it was open. Close it, open it from where it is now, then update."


def parse_version(tag: str) -> tuple[int, ...]:
    parts = tag.lstrip("vV").split(".")
    if not parts or not all(p.isdigit() for p in parts):
        raise UpdateError(f"unrecognised version {tag!r}")
    return tuple(int(p) for p in parts)


def _gh() -> str | None:
    # only where it is installed: a search would also look in the folder the app was started from
    default = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "GitHub CLI" / "gh.exe"
    return str(default) if default.exists() else None


def _run_gh(*args: str, timeout: int) -> str:
    gh = _gh()
    if not gh:
        raise UpdateError("GitHub did not answer the way it should. Try again in an hour.")
    try:
        r = subprocess.run([gh, *args], capture_output=True, text=True, timeout=timeout, creationflags=_NO_WINDOW,
                           stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        raise UpdateError("GitHub took too long to answer. Try again.")
    except OSError as e:
        raise UpdateError(f"Could not start the GitHub CLI ({e.__class__.__name__}).")
    if r.returncode:
        raise UpdateError("GitHub said: " + (r.stderr.strip().splitlines() or ["unknown error"])[-1])
    return r.stdout


def _latest_release() -> dict:
    try:
        req = urllib.request.Request(f"https://api.github.com/repos/{REPO}/releases/latest",
                                     headers={"Accept": "application/vnd.github+json", "User-Agent": "cfop-coach"})
        with urllib.request.urlopen(req, timeout=8) as r:
            return {**json.load(r), "_public": True}
    except urllib.error.HTTPError:
        return json.loads(_run_gh("api", f"repos/{REPO}/releases/latest", timeout=20))
    except (OSError, http.client.HTTPException, ValueError) as e:
        raise UpdateError(f"Could not reach GitHub ({e.__class__.__name__}). Check your connection.")


def installable() -> bool:
    """Only the single-file exe can replace itself; a source checkout or folder build can't."""
    meipass = getattr(sys, "_MEIPASS", None)
    return bool(getattr(sys, "frozen", False) and meipass and Path(meipass).parent != Path(sys.executable).parent)


def check() -> dict:
    rel = _latest_release()
    tag = rel.get("tag_name", "")
    asset = next((a for a in rel.get("assets", []) if a.get("name") == ASSET), None)
    newer = parse_version(tag) > parse_version(VERSION)
    return {"current": VERSION, "latest": tag.lstrip("v"), "newer": newer and asset is not None,
            "notes": rel.get("body", ""), "installable": installable(), "ready": state["ready"]}


def _download(rel: dict, asset: dict, folder: Path) -> Path:
    target = folder / ASSET
    if rel.get("_public"):
        with urllib.request.urlopen(asset["browser_download_url"], timeout=60) as r, open(target, "wb") as f:
            shutil.copyfileobj(r, f)
    else:
        _run_gh("release", "download", rel["tag_name"], "--repo", REPO, "--pattern", ASSET, "--dir", str(folder), timeout=600)
    return target


def verify(path: Path, asset: dict) -> None:
    want = str(asset.get("digest") or "")
    if not want.startswith("sha256:"):
        raise UpdateError("The release has no checksum, so it was not installed.")
    got = hashlib.sha256(path.read_bytes()).hexdigest()
    if got != want.split(":", 1)[1] or path.stat().st_size != asset.get("size"):
        raise UpdateError("The download did not match GitHub's checksum, so it was not installed.")


def swap(new: Path, current: Path) -> None:
    """Put ``new`` where ``current`` is. If anything fails, the current program is left as it was."""
    old = current.with_suffix(".old.exe")
    old.unlink(missing_ok=True)
    staged = current.with_suffix(".new.exe")
    shutil.copyfile(new, staged)               # same drive as the target, so the renames below are atomic
    try:
        os.replace(current, old)
        try:
            os.replace(staged, current)
        except OSError:
            os.replace(old, current)
            raise
    except OSError:
        staged.unlink(missing_ok=True)         # never leave a stray copy next to the program
        raise


def install() -> dict:
    if not installable():
        raise UpdateError("This copy can't update itself. Download CFOPCoach.exe from the release once; it will after that.")
    if not _lock.acquire(blocking=False):
        raise UpdateError("An update is already downloading.")
    try:
        rel = _latest_release()
        asset = next((a for a in rel.get("assets", []) if a.get("name") == ASSET), None)
        if not asset or parse_version(rel["tag_name"]) <= parse_version(VERSION):
            raise UpdateError("You already have the newest version.")
        if not Path(sys.executable).exists():
            raise UpdateError(MOVED)
        with tempfile.TemporaryDirectory() as tmp:
            try:
                new = _download(rel, asset, Path(tmp))
                verify(new, asset)
            except (OSError, http.client.HTTPException) as e:
                raise UpdateError(f"The download did not finish ({e.__class__.__name__}), so nothing was installed.")
            try:
                swap(new, Path(sys.executable))
            except OSError:
                raise UpdateError("Could not replace the program file. Move CFOPCoach.exe to a folder you can write to.")
        state["ready"] = rel["tag_name"].lstrip("v")
        return {"ready": state["ready"]}
    finally:
        _lock.release()


def fresh_env() -> dict:
    """Environment for starting our own exe again: without this a one-file build reuses the parent's temporary
    folder, which disappears when the parent exits."""
    return {**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1"}


def relaunch() -> None:
    if not Path(sys.executable).exists():
        raise UpdateError(MOVED)
    subprocess.Popen([sys.executable], env=fresh_env(), close_fds=True)


def cleanup_old() -> None:
    """Remove the previous exe after an update (retrying while the old process is still closing)."""
    if not installable():
        return
    leftovers = [Path(sys.executable).with_suffix(s) for s in (".old.exe", ".new.exe")]

    def sweep():
        import time
        for _ in range(20):
            try:
                for p in leftovers:
                    p.unlink(missing_ok=True)
                return
            except OSError:
                time.sleep(1)

    threading.Thread(target=sweep, daemon=True).start()
