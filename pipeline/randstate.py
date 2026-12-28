"""Random-state 3x3 scrambles via Herbert Kociemba's two-phase solver (RubikTwoPhase, GPL-3, used as a library).
Tables are generated once into data/twophase (a few minutes), then cached on disk."""
from __future__ import annotations

import os
import threading
from pathlib import Path

from .cube import Cube

from .paths import user_dir

_TABLES = user_dir() / "twophase"
_lock = threading.Lock()
_mods = None


def _load():
    global _mods
    with _lock:
        if _mods is None:
            _TABLES.mkdir(parents=True, exist_ok=True)
            import twophase.defs as defs
            defs.FOLDER = str(_TABLES)
            import twophase.cubie as cubie
            import twophase.solver as solver
            _mods = (cubie, solver)
        return _mods


def _invert(moves: str) -> str:
    """The solver prints moves like R1 / R2 / R3 (and R3'-style suffixes); normalise first, then invert."""
    from .cube import parse_moves
    out = []
    for t in reversed(parse_moves(moves)):
        out.append(t if t.endswith("2") else (t[:-1] if t.endswith("'") else t + "'"))
    return " ".join(out)


def random_state_scramble(max_len: int = 21) -> dict:
    cubie, _ = _load()
    cc = cubie.CubieCube()
    cc.randomize()
    facelets = cc.to_facelet_cube().to_string()
    scr = scramble_for(facelets, max_len)
    return {"scramble": scr, "facelets": facelets, "length": len(scr.split())}


def scramble_for(facelets: str, max_len: int = 21) -> str:
    """A short scramble that ends in exactly this cube."""
    sol = _load()[1].solve(facelets, max_len, 2)
    return _invert(sol[:sol.index("(")].strip())


def verify(scramble: str, facelets: str) -> bool:
    return Cube.solved().apply(scramble).facelets() == facelets


_MARK = _TABLES / ".ready"


def ready() -> bool:
    return _MARK.exists()


def warm() -> None:
    """Load (building on first run) the tables and prove they work; marks the sampler ready."""
    r = random_state_scramble()
    if verify(r["scramble"], r["facelets"]):
        _MARK.parent.mkdir(parents=True, exist_ok=True)
        _MARK.write_text("ok")


_BUILDING = _TABLES / ".building"


def start_background() -> None:
    """Never starve the UI: the first-run table build runs in a separate low-priority process."""
    import subprocess
    import sys
    import time
    if ready():
        return          # load on first use: the tables take about 80 MB, and a study session may never need a scramble
    if _BUILDING.exists() and time.time() - _BUILDING.stat().st_mtime < 120:
        return                                                    # a live build touches its lock every 30 s
    _TABLES.mkdir(parents=True, exist_ok=True)
    _BUILDING.write_text(str(time.time()))
    cmd = [sys.executable, "--build-tables"] if getattr(sys, "frozen", False) else [sys.executable, "-m", "pipeline.randstate"]
    flags = 0x00004000 | 0x08000000 if os.name == "nt" else 0       # BELOW_NORMAL priority, no console window
    env = {**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1"}      # a one-file child needs its own unpack folder
    subprocess.Popen(cmd, env=env, creationflags=flags, cwd=None if getattr(sys, "frozen", False) else str(Path(__file__).resolve().parent.parent))


def build_with_heartbeat() -> None:
    """Child-process entry: build the tables while keeping the lock fresh, so a killed build is retried next launch."""
    import time
    done = threading.Event()

    def beat():
        while not done.wait(30):
            _BUILDING.write_text(str(time.time()))

    threading.Thread(target=beat, daemon=True).start()
    try:
        warm()
    finally:
        done.set()
        _BUILDING.unlink(missing_ok=True)


if __name__ == "__main__":
    build_with_heartbeat()
