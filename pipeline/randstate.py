"""Random-state 3x3 scrambles: a position that is as likely as any other, and the moves that lead to it (see two_phase.py)."""
from __future__ import annotations

import random

from . import two_phase
from .cube import Cube


def random_state_scramble(max_len: int = 21) -> dict:
    facelets = two_phase.random_position()
    scr = scramble_for(facelets, max_len)
    return {"scramble": scr, "facelets": facelets, "length": len(scr.split())}


def scramble_for(facelets: str, max_len: int = 21, avoid: int | None = None) -> str:
    """A short scramble that ends in exactly this cube. `avoid`: the pair of sides its last move must not turn, see `two_phase.solve`."""
    return " ".join(two_phase.undo(two_phase.solve(facelets, max_len, avoid=avoid)))


# One of each holds the cube in every one of the 24 ways exactly once.
HOLDS = [(a, b) for a in ("", "Rw", "Rw2", "Rw'", "Fw", "Fw'") for b in ("", "Uw", "Uw2", "Uw'")]
_AXIS = {f: i for i, pair in enumerate(("UD", "RL", "FB")) for f in pair}


def _sides(hold: tuple) -> int | None:
    return next((_AXIS[h[0]] for h in hold if h), None)


def _clash(moves: str, hold: tuple) -> bool:
    """Whether the scramble ends on the layers the first wide turn takes, as in R Rw."""
    return bool(moves) and _AXIS[moves.split()[-1][0]] == _sides(hold)


def blind_scramble(rng: random.Random | None = None) -> str:
    """For blindfolded solves: a random position, then up to two wide turns, so that the cube is held in any way at the end (4b3a), as competitions write it.
    The moves before them end on other layers, so that nothing is turned back or turned twice."""
    rng = rng or random.Random()
    facelets, hold = two_phase.random_position(rng=rng), rng.choice(HOLDS)
    return " ".join(filter(None, (scramble_for(facelets, avoid=_sides(hold)), *hold)))


def hold_at_random(moves: str, rng: random.Random) -> str:
    """The same end for random moves, which are free to end elsewhere."""
    hold = rng.choice(HOLDS)
    while _clash(moves, hold):
        moves = moves.rsplit(" ", 1)[0]
    return " ".join(filter(None, (moves, *hold)))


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
