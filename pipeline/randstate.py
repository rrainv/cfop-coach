"""Random-state 3x3 scrambles: a position that is as likely as any other, and the moves that lead to it (see two_phase.py)."""
from __future__ import annotations

from . import two_phase
from .cube import Cube


def random_state_scramble(max_len: int = 21) -> dict:
    facelets = two_phase.random_position()
    scr = scramble_for(facelets, max_len)
    return {"scramble": scr, "facelets": facelets, "length": len(scr.split())}


def scramble_for(facelets: str, max_len: int = 21) -> str:
    """A short scramble that ends in exactly this cube."""
    return " ".join(two_phase.undo(two_phase.solve(facelets, max_len)))


def verify(scramble: str, facelets: str) -> bool:
    return Cube.solved().apply(scramble).facelets() == facelets


def ready() -> bool:
    return two_phase.FILE.exists()


# What versions up to 0.14.0 wrote into their folder "twophase": 70 MB that nothing reads any more.
OLD_FILES = {".ready", ".building", "co_classidx", "co_rep", "co_sym", "conj_twist", "conj_ud_edges", "fs_classidx", "fs_rep", "fs_sym", "move_corners",
             "move_d_edges", "move_flip", "move_slice_sorted", "move_twist", "move_u_edges", "move_ud_edges", "phase1_prun", "phase2_cornsliceprun",
             "phase2_edgemerge", "phase2_prun"}


def tidy(home) -> bool:
    """Gives that room back. A folder with anything else in it is left alone."""
    old = home / "twophase"
    if not old.is_dir() or old.is_symlink() or any(p.name not in OLD_FILES or not p.is_file() for p in old.iterdir()):
        return False
    try:
        for p in list(old.iterdir()):
            p.unlink()
        old.rmdir()
    except OSError:                                                          # an older copy may still have one open
        return False
    return True
