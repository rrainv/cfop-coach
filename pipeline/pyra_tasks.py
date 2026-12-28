"""Exercises for the Pyraminx: a V, a layer or a top to start with, where the last edge ends up, and the last turn."""
from __future__ import annotations

import random

from . import pyra
from . import pyra_cases as pc

FIND = ("v", "layer", "top")
KINDS = FIND + ("next", "turn")
EMPTY = {"v": "There is no V yet. Two edges of a layer and the corner between them have to match, and the other two corners of that layer too.",
         "layer": "There is no finished layer yet. All three edges and all three corners of one layer have to match.",
         "top": "There is no finished top yet. The three edges around one corner have to match it."}


def _best(net: dict, kind: str) -> list[dict]:
    seen, out = set(), []
    for w in pyra.starts(net, kind, 0 if kind == "layer" else 1):          # one move more takes seconds for a layer
        if w["alg"] not in seen and len(out) < 8:
            seen.add(w["alg"])
            out.append({"alg": w["alg"], "moves": w["moves"], "colour": _side(net, w["corner"], kind)})
    return out


def ways(net: dict) -> dict:
    """The shortest starts of each kind, and the case that each one leaves."""
    follows = {"v": ("l4e", "l3e"), "layer": ("l3e",), "top": ("turn", "base")}
    out = {}
    for kind, sets in follows.items():
        out[kind] = []
        for w in pyra.starts(net, kind, 0 if kind == "layer" else 1)[:4]:
            end = pyra.after(net, w["alg"])
            case = next((c["case"] for c in pc.which(end) if c["corner"] == w["corner"] and c["set"] in sets), None)
            out[kind].append({"alg": w["alg"], "moves": w["moves"], "colour": _side(net, w["corner"], kind), "case": case})
    return out


def _side(net: dict, corner: str, kind: str) -> str:
    """The colour of the layer across from this corner. A top is named by the colour its corner lacks."""
    s = pyra.state(net)
    return next(iter(set("GRBY") - {s[k] for k in pyra.SLOTS[corner]}))


def _edge_words(colours) -> str:
    return " and ".join(sorted((pc.NAME[c] for c in colours), key=["green", "red", "blue", "yellow"].index))


def make(kind: str, rng: random.Random) -> dict:
    while True:
        scramble = pyra.scramble(rng)
        big = " ".join(m for m in scramble.split() if m[0].isupper())       # the tips say nothing about the start
        net = pyra.net(big)
        out = {"kind": kind, "scramble": big, "net": net}
        if kind != "next":
            return out
        ways = [w for w in pyra.starts(net, "v", 0) if 2 <= w["moves"] <= 4]
        if ways:
            w = rng.choice(ways)
            end = pyra.after(net, w["alg"])
            c, open_edge = next(d for d in pyra.done(end, "v") if d[0] == w["corner"])
            s = pyra.play("", pyra.state(pc.held(end, c, open_edge)))
            pieces = pyra._plain(pc.held(end, c, open_edge))
            e, side = pc.yellow(pieces)
            colours = {s[k] for k in pyra.SLOTS[e]}
            return {**out, "alg": w["alg"], "moves": w["moves"], "colour": _side(net, c, "v"), "edge": _edge_words(colours),
                    "answer": "top" if e != "LR" else "done" if side == "D" else "flipped", "case": pc._keys().get(pc.key(pyra._read(pieces)[:2]))}


def last_turn(cid: str, alg: str, rng: random.Random) -> dict:
    """A case of the last edges, held so that the alg starts at once, and the turn of the top that is left at the end.
    Only U turns the top corner, so the turns of U in the alg and the corner now tell the end."""
    c = pc.by_id()[cid]
    if c["set"] not in ("l3e", "l4e"):
        raise KeyError(cid)
    known = pc.check(cid, alg) if alg else None
    a = {"alg": alg, **known} if known else c["algs"][0]
    setup = pc.join(rng.choice(pc.SPIN), c["setup"], a["turn"])
    last = next(u for u in pc.SPIN if pyra.solved(pyra.play(pc.join(setup, a["alg"], u))))
    turns = sum(-1 if m.endswith("'") else 1 for m in pyra.parse(a["alg"]) if m[0] == "U")
    s = pyra.play(setup)
    off = pyra._read(pyra._plain(pyra.faces(s)))[1] // 27                   # how far the top corner is turned already
    return {"kind": "turn", "case": cid, "setup": setup, "alg": a["alg"], "last": last, "off": ["", "U", "U'"][off], "sum": ["", "U", "U'"][turns % 3]}


def check(kind: str, scramble: str, text: str) -> dict:
    """{ok, moves, why, best}. Without moves it only shows the shortest ways."""
    net = pyra.net(scramble)
    if not text:
        return {"ok": False, "moves": None, "why": "", "best": _best(net, kind)}
    moves = pyra.length(text)
    if not pyra.has(pyra.after(net, text), kind):
        return {"ok": False, "moves": moves, "why": EMPTY[kind], "best": None}
    return {"ok": True, "moves": moves, "why": "", "best": _best(net, kind)}
