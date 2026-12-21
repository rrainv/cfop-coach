"""Alg normalisation and objective metrics (no heuristic 'bad alg' penalties)."""
from __future__ import annotations

from .cube import parse_moves

ROT = set("xyz")


def strip_leading_rotations(alg: str) -> tuple[str, str]:
    toks = parse_moves(alg)
    i = 0
    while i < len(toks) and toks[i][0] == "y":
        i += 1
    return " ".join(toks[i:]), " ".join(toks[:i])


def _real(alg: str) -> list[str]:
    return [t for t in parse_moves(alg) if t[0] not in ROT]


def stm(alg: str) -> int:
    return len(_real(alg))


def qtm(alg: str) -> int:
    return sum(2 if t.endswith("2") else 1 for t in _real(alg))


def etm(alg: str) -> int:
    """Execution turn metric: STM counting rotations as one move each."""
    return len(parse_moves(alg))


def _inv(t: str) -> str:
    if t.endswith("2"):
        return t
    return t[:-1] if t.endswith("'") else t + "'"


_PAIRS = {  # adjacent wide+face pair -> slice move
    ("r", "R'"): "M'", ("r'", "R"): "M", ("l'", "L"): "M'", ("l", "L'"): "M",
    ("f", "F'"): "S", ("f'", "F"): "S'", ("b'", "B"): "S", ("b", "B'"): "S'",
    ("R'", "r"): "M'", ("R", "r'"): "M", ("L", "l'"): "M'", ("L'", "l"): "M",
    ("F'", "f"): "S", ("F", "f'"): "S'",
}


def slice_equivalents(alg: str) -> list[str]:
    """Algebraically identical rewrites that replace wide+face pairs by M/S."""
    toks = parse_moves(alg)
    out, i, changed = [], 0, False
    while i < len(toks):
        if i + 1 < len(toks) and (toks[i], toks[i + 1]) in _PAIRS:
            out.append(_PAIRS[(toks[i], toks[i + 1])])
            i += 2
            changed = True
        else:
            out.append(toks[i])
            i += 1
    return [" ".join(out)] if changed else []


def move_group(alg: str) -> str:
    base = {t[0] for t in parse_moves(alg)}
    low = {b.lower() for b in base}
    if base <= {"R", "U"}:
        return "2-gen RU"
    if base <= {"R", "U", "F"}:
        return "RUF"
    if base <= {"R", "U", "D"}:
        return "RUD"
    if "M" in base and base <= {"M", "U", "R", "r", "L"}:
        return "MU"
    if "S" in base or "f" in base:
        return "RUS" if low <= {"r", "u", "s", "f"} else "other"
    return "other"


_MIRROR = {"R": "L'", "L": "R'", "r": "l'", "l": "r'", "M": "M", "x": "x"}


def mirror_alg(alg: str) -> str:
    """Reflect an alg through the x=0 plane (left/right mirror)."""
    out = []
    for t in parse_moves(alg):
        base, mod = t[0], t[1:]
        m = _MIRROR.get(base, base + "'")
        mb, mm = m[0], m[1:]
        if mod == "2":
            out.append(mb + "2")
        elif mod == "'":
            out.append(mb + ("" if mm == "'" else "'"))
        else:
            out.append(mb + mm)
    return " ".join(out)
