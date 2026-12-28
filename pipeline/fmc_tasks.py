"""Exercises for fewest moves. Each gives a scramble and a goal, checks what you found, and knows how short it can be."""
from __future__ import annotations

import random

from . import fmc as f
from . import fmc_library as lib
from .cube import Cube

KINDS = ("count", "block", "eo", "dr", "htr", "three", "insert", "write")


def _walk(rng: random.Random, moves, n: int) -> list[str]:
    out: list[str] = []
    while len(out) < n:
        out = f.cancel([*out, rng.choice(moves)])
    return out


def _hide(moves: list[str], tables: bool) -> str:
    """Another scramble that ends in the same cube, so that its last turns do not give the answer away."""
    from . import randstate
    if tables:
        return randstate.scramble_for(Cube.solved().apply(moves).facelets())
    return " ".join(f.undo(f.chain(" ".join(moves))["solution"].split()))


def _far(kind: str, s) -> int:
    if kind == "dr":
        return f._dr_far()[f._co(s[1]) * 495 + f._sl(s[2])]
    return f._htr_far()[lib._htr_key(s)]


def make(kind: str, rng: random.Random, tables: bool = False) -> dict:
    """{kind, scramble} and what else the exercise shows."""
    if kind in ("count", "block", "eo"):
        moves = _walk(rng, f.TURNS, 20 if kind != "count" else 12)
        out = {"kind": kind, "scramble": " ".join(moves)}
        if kind == "count":
            s = f._cubies(moves)
            out.update(bad=[lib.place(p) for p, x in zip(f._EDGE, s[3]) if x], cells={lib.place(p): lib.cell(lib.edge_sticker(p)) for p in f._EDGE})
        return out
    if kind in ("dr", "htr"):
        allowed = f._EO_KEEP if kind == "dr" else f._DR_KEEP
        while True:
            moves = _walk(rng, allowed, 18)
            if kind == "dr":
                # a random walk is seven or eight turns away, so go most of the way there
                moves = f.cancel([*moves, *f.drs(f._cubies(moves), 0, 1)[0][:-rng.choice((3, 4, 4, 5))]])
            if 3 <= _far(kind, f._cubies(moves)) <= (5 if kind == "dr" else 6):
                return {"kind": kind, "scramble": _hide(moves, tables)}
    if kind == "three":
        c = rng.choice([c for c in lib.cases() if c["set"] == "corner" and c["moves"] < 11])
        sym = rng.choice(lib.ALL48)
        alg = lib.look(c["algs"][0]["alg"].split(), sym)
        effect, first = f._effect(alg), None
        moved = f._moved(effect)
        first = rng.choice(moved)
        ring = [first, effect[first], effect[effect[first]]]
        return {"kind": kind, "scramble": _hide(f.undo(alg), tables), "marks": {lib.cell(f._ALL[i]): str(k + 1) for k, i in enumerate(ring)},
                "places": [lib.name_of(f._ALL[i]) for i in ring]}
    if kind == "insert":
        c = rng.choice([c for c in lib.cases() if c["set"] == "corner" and c["moves"] == 8])
        alg, skeleton = lib.look(c["algs"][0]["alg"].split(), rng.choice(lib.ALL48)), _walk(rng, f.TURNS, 9)
        at = rng.randrange(1, 9)
        return {"kind": kind, "scramble": _hide(f.undo([*skeleton[:at], *alg, *skeleton[at:]]), tables), "skeleton": " ".join(skeleton)}
    if kind == "write":
        whole = _walk(rng, f.TURNS, 9)
        while whole[4][0] == whole[5][0] or not f.cancel(whole) == whole:
            whole = _walk(rng, f.TURNS, 9)
        inverse = f.undo(whole[5:])
        return {"kind": kind, "scramble": _hide(f.undo(whole), tables), "lines": [" ".join(whole[:3]), f"({' '.join(inverse[:2])})", " ".join(whole[3:5]), f"({' '.join(inverse[2:])})"],
                "answer": " ".join(whole)}
    raise ValueError("unknown exercise")


def _best(kind: str, scramble: str, extra: dict) -> list[str]:
    state = f._cubies(f.plain(f.parse_moves(scramble)))
    if kind == "block":
        return list(dict.fromkeys(b["alg"] for b in f.blocks(scramble) if not b["inverse"]))[:3]
    if kind == "eo":
        rows = sorted((x for x in f.starts(scramble) if not x["inverse"]), key=lambda x: x["moves"])
        return [x["best"][0]["alg"] for x in rows]
    if kind in ("dr", "htr"):
        return [" ".join(a) for a in lib.ways(kind, state)[:3]]
    if kind == "three":
        need = f._inverse(f._effect(f.plain(f.parse_moves(scramble))))
        return [" ".join(a) for a in sorted(f.three_cycles().get(need, []), key=lambda a: (len(a), lib.effort(a)))[:3]]
    if kind == "insert":
        return [x["solution"] for x in f.insertions(scramble, extra.get("skeleton", "")).get("found", [])[:3]]
    return [extra.get("answer", "")]


def check(kind: str, scramble: str, text: str, extra: dict | None = None) -> dict:
    """{ok, moves, why, best}. An empty answer gives up and only shows the best ways."""
    extra = extra or {}
    best = [{"alg": a, "moves": len(a.split())} for a in _best(kind, scramble, extra) if a]
    if not text.strip():
        return {"ok": False, "why": "", "moves": None, "best": best}
    try:
        typed = f.read(text)
    except f.Unreadable as e:
        return {"ok": False, "why": str(e), "moves": None, "best": None}
    d = f.describe([*f.plain(f.parse_moves(scramble)), *f.plain(typed)])
    ok = {"block": bool(d["best"]) or d["solved"], "eo": 0 in d["eo"].values(), "dr": bool(d["dr"]), "htr": d["htr"]}.get(kind, d["solved"])
    why = {"block": "There is no 2x2x2 block on the cube yet.", "eo": f"Not yet. Bad edges: {d['eo']['FB']} for front and back, {d['eo']['RL']} for right and left, {d['eo']['UD']} for top and bottom.",
           "dr": "This is not a domino yet.", "htr": "Half turns are not enough yet."}.get(kind, f"This does not solve the cube. {d['left']}".strip())
    return {"ok": ok, "why": "" if ok else why, "moves": f.count(typed), "best": best if ok else None}
