"""Exercises for the 2x2: a short first side, a whole first layer, and naming the top before you start."""
from __future__ import annotations

import random

from . import two, two_cases
from .cube import Cube, parse_moves

KINDS = ("side", "layer", "next", "flow", "turn", "cancel")
TOPS = [c for c in two.cases() if c["kind"] == "top"]


def _ways(kind: str, scramble: str) -> list[dict]:
    faces = two.net(f"z2 {scramble}")
    if kind == "layer":
        return two.first_faces(faces, 3, 7, True)
    return two.first_faces(faces, 6)


ENDS = ("R U R'", "R U' R'", "R U2 R'", "F' U F", "F' U' F", "F' U2 F")          # the last corner goes into the first layer


def merged(alg: str) -> str:
    """The same turns, with neighbouring turns of one side written as one."""
    out: list[list] = []
    for m in parse_moves(alg):
        n = {"": 1, "2": 2, "'": 3}[m[1:]]
        if out and out[-1][0] == m[0]:
            out[-1][1] = (out[-1][1] + n) % 4
            if not out[-1][1]:
                out.pop()
        else:
            out.append([m[0], n])
    return " ".join(f + ["", "", "2", "'"][n] for f, n in out)


def _cancel(rng: random.Random) -> dict:
    """The end of a first layer and the CLL alg after it, where at least one turn is saved between them."""
    while True:
        c = rng.choice([c for c in two_cases.load()["cases"] if c["set"] == "cll"])
        a, end = rng.choice(c["algs"]), rng.choice(ENDS)
        if not two_cases.simple(a["alg"]):
            continue
        whole = f"{end} {a['alg']}"
        short = merged(whole)
        if short and len(short.split()) < len(whole.split()):
            return {"kind": "cancel", "setup": " ".join(two.invert(parse_moves(whole))), "case": c["id"], "first": end, "alg": a["alg"], "moves": len(whole.split())}


def _flow(rng: random.Random) -> dict:
    """One side is done. The bottom layer can be read before the top alg, because the alg leaves it as it is."""
    top = rng.choice(TOPS)
    alg = top["algs"][0]["alg"]
    bars = rng.choice([c for c in two.cases() if c["kind"] == "bars"])
    over = rng.choice(("", "x2"))
    setup = " ".join(p for p in (bars["setup"], over, rng.choice(("", "y", "y2", "y'")), rng.choice(("", "U", "U2", "U'")), " ".join(two.invert(parse_moves(alg)))) if p)
    return {"kind": "flow", "setup": setup, "top": top["id"], "alg": alg, "bottom": two.layer(two.net(setup), 1), "end": bars["id"]}


def make(kind: str, rng: random.Random) -> dict:
    if kind in ("cancel", "flow"):
        return {"cancel": _cancel, "flow": _flow}[kind](rng)
    while True:
        scramble = two.scramble(rng)
        out = {"kind": kind, "scramble": scramble, "net": two.net(f"z2 {scramble}")}
        if kind != "next":
            return out
        # a side of two to four moves, and a top that still has to be solved
        ways = [w for w in _ways("side", scramble) if 2 <= w["moves"] <= 4 and w["top"]]
        if ways:
            w = ways[0]
            return {**out, "alg": w["alg"], "over": w["over"], "colour": w["colour"], "top": w["top"], "moves": w["moves"]}


def check(kind: str, scramble: str, text: str) -> dict:
    """{ok, moves, why, best}. Without moves it only shows the shortest ways."""
    if kind == "cancel":
        return _joined(scramble, text)
    best = [{k: w[k] for k in ("alg", "moves", "over", "colour")} for w in _ways(kind, scramble)]
    if not text:
        return {"ok": False, "moves": None, "why": "", "best": best}
    end = two.net(f"z2 {scramble} {text}")
    sides = [f for f in "UDFBRL" if len(set(end[f])) == 1]
    moves = len([m for m in parse_moves(text) if m[0] not in "xyz"])
    if kind == "layer" and sides and not any(two.has_layer(end, f) for f in sides):
        return {"ok": False, "moves": moves, "why": "One side is done, but the colours around it do not match yet.", "best": None}
    if not sides:
        return {"ok": False, "moves": moves, "why": "No side has only one colour yet.", "best": None}
    return {"ok": True, "moves": moves, "why": "", "best": best}


def _joined(setup: str, text: str) -> dict:
    """``setup`` is a solved cube with both parts undone, so the parts are what undoes it."""
    whole = " ".join(two.invert(parse_moves(setup)))
    short = merged(whole)
    best = [{"alg": short, "moves": len(short.split()), "over": "", "colour": ""}]
    if not text:
        return {"ok": False, "moves": None, "why": "", "best": best}
    moves = len([m for m in parse_moves(text) if m[0] not in "xyz"])
    if not two.solved(Cube.solved().apply(f"{setup} {text}")):
        return {"ok": False, "moves": moves, "why": "This does not solve the cube. The moves have to do the same as both parts together.", "best": None}
    if moves > best[0]["moves"]:
        return {"ok": False, "moves": moves, "why": "It solves the cube, but turns that meet can still become one, or none.", "best": None}
    return {"ok": True, "moves": moves, "why": "", "best": best}
