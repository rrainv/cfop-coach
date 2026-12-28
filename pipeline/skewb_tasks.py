"""Exercises for the Skewb: a first layer on a scramble, and what it leaves. Everything here is written in the letters of
the algs. Only scrambles use the letters of the WCA."""
from __future__ import annotations

import random
from functools import lru_cache

from . import skewb
from . import skewb_cases as sc

FIND = ("layer",)
KINDS = FIND + ("next",)
SIDES = skewb.FACES
EMPTY = "There is no finished layer yet. The five stickers of one side have to match, and around it the two lower stickers of each side too."


def letters(text: str) -> str:
    """Moves in the letters of the WCA, in those of the algs."""
    return " ".join(sc.FROM_WCA[m[0]] + m[1:] for m in text.split())


def layers(sides: dict) -> list[str]:
    """The sides whose layer is finished."""
    s = skewb.state(sides)
    return [f for f in SIDES if sc.layer(s, f)]


@lru_cache(None)
def _ends() -> dict[int, tuple]:
    """The number of every position that has a finished layer, and on which sides."""
    corners, centres, _, _ = skewb._tables()
    out: dict[int, tuple] = {}
    for cs, c in corners.items():
        s = [""] * 30
        for name, piece in zip(skewb.CORNERS, cs):
            home, t = skewb.CORNERS[piece // 3], piece % 3
            for i, slot in enumerate(skewb.SLOTS[name]):
                s[slot] = skewb._HOME[home][(i - t) % 3]
        for at, f in enumerate(SIDES):
            wants = s[5 * at]                                               # the centre that this side needs
            s[5 * at + 2] = wants
            if sc.layer(tuple(s), f):
                for zs, z in centres.items():
                    if zs[at] == wants:
                        n = c * 360 + z
                        out[n] = out.get(n, ()) + (f,)
            s[5 * at + 2] = ""
    return out


def starts(sides: dict, more: int = 0) -> list[dict]:
    """The shortest ways to a finished layer of any colour, and those up to `more` moves longer."""
    at = skewb._read(skewb._plain(sides))
    _, _, cgo, zgo = skewb._tables()
    ends, front, seen, out, depth, until = _ends(), {at: ()}, {at}, [], 0, 99
    while front and depth <= until:
        for n, path in front.items():
            for f in ends.get(n, ()):
                until = min(until, depth + more)
                out.append({"alg": letters(" ".join(skewb.TURNS[t] for t in path)), "moves": depth, "side": f})
        new = {}
        if depth < until:
            for n, path in front.items():
                for t in range(8):
                    if path and path[-1] // 2 == t // 2:
                        continue
                    m = cgo[t][n // 360] * 360 + zgo[t][n % 360]
                    if m not in seen:
                        seen.add(m)
                        new[m] = path + (t,)
        front, depth = new, depth + 1
    for w in out:
        end = skewb.after(sides, w["alg"], "scdb")
        w["colour"] = end[w["side"]][2]
    return out


def left(sides: dict, side: str) -> dict:
    """What a finished layer leaves: how the other corners lie, and the case that one alg solves."""
    colour = skewb.WORD[sides[side][2]]
    mine = {c["set"]: c["case"] for c in sc.which(sides) if c["bottom"] == colour}
    return {"corners": mine.get("corners"), "case": mine.get("all") or mine.get("centres")}


def ways(sides: dict) -> list[dict]:
    """Up to six short layers and what each one leaves."""
    return [{k: w[k] for k in ("alg", "moves", "colour")} | left(skewb.after(sides, w["alg"], "scdb"), w["side"]) for w in starts(sides, 1)[:6]]


def solve(sides: dict) -> dict:
    r = skewb.solve(sides, 12)
    return {"moves": r["moves"], "solutions": [letters(s) for s in r["solutions"]]}


def make(kind: str, rng: random.Random) -> dict:
    while True:
        scramble = skewb.scramble(rng)
        net = skewb.net(scramble)
        out = {"kind": kind, "scramble": scramble, "net": net}
        if kind != "next":
            return out
        good = [w for w in starts(net) if 1 <= w["moves"] <= 3]
        if good:
            w = rng.choice(good)
            got = left(skewb.after(net, w["alg"], "scdb"), w["side"])
            return {**out, "alg": w["alg"], "moves": w["moves"], "colour": w["colour"], "answer": (got["corners"] or "corners-done").split("-")[1], "case": got["case"]}


def check(kind: str, scramble: str, text: str) -> dict:
    """{ok, moves, why, best}. Without moves it only shows the shortest ways."""
    net = skewb.net(scramble)
    best = lambda: [{k: w[k] for k in ("alg", "moves", "colour")} for w in starts(net)[:8]]
    if not text:
        return {"ok": False, "moves": None, "why": "", "best": best()}
    moves = skewb.length(text, "scdb")
    if not layers(skewb.after(net, text, "scdb")):
        return {"ok": False, "moves": moves, "why": EMPTY, "best": None}
    return {"ok": True, "moves": moves, "why": "", "best": best()}
