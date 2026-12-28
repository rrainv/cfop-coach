"""Look-ahead drills for F2L: real positions in the middle of a solve, with answers worked out by the simulator.

follow   a pair goes in; where do the corner and edge of the next pair end up?
stays    the moves for one pair; which other pairs are still the same case afterwards? A turn of the top does not count.
easiest  which open pair has the shortest solution? Always at least two moves shorter than the rest."""
from __future__ import annotations

import json
import random
from functools import lru_cache
from statistics import median

from pipeline.f2l_finder import OUT, SLOTS, SOLVED, TAKE_OUT, TOPS, TURN, _broken, _key, comfortable, tidy

DRILLS = ("follow", "stays", "easiest")
RECENT = 20                                                             # answers the record on the page looks back at


@lru_cache(maxsize=1)
def _finder() -> dict:
    return json.loads(OUT.read_text("utf-8"))["slots"]


def _run(state: bytes, alg: str) -> bytes:
    for m in alg.split():
        state = state.translate(TURN[m])
    return state


def _usual(state: bytes, slot: str) -> str:
    """What the case finder suggests in R U F L moves: what people do, and not always the shortest."""
    return next(s["alg"] for s in _finder()[slot][_key(state, slot)]["solutions"] if comfortable(s["alg"]))


def _shortest(state: bytes, slot: str, empty: frozenset) -> str:
    """The shortest R U F L solution; one that needs another empty slot counts when that slot is empty."""
    entry = _finder()[slot][_key(state, slot)]
    algs = [s["alg"] for s in entry["solutions"]] + [s["alg"] for s in entry["empty"] if s["slot"] in empty]
    return min(filter(comfortable, algs), key=lambda a: len(a.split()))


def _position(rng: random.Random, least: int) -> tuple[str, bytes, frozenset]:
    """Take pairs out and mix them with the top: (setup, state, open slots)."""
    while True:
        slots = rng.sample(list(SLOTS), rng.randint(least, 4))
        moves: list[str] = []
        for slot in slots + rng.choices(slots, k=rng.randint(2, 4)):
            go, back = rng.choice(TAKE_OUT[slot])
            moves += [go, rng.choice(TOPS[1:]), back, rng.choice(TOPS[1:])]
        setup = tidy(moves)
        state = _run(SOLVED, setup)
        if len(setup.split()) <= 28 and _broken(state) == frozenset(slots):
            return setup, state, frozenset(slots)


def _round(drill: str, rng: random.Random) -> dict | None:
    setup, state, empty = _position(rng, 2 if drill == "follow" else 3)
    pairs = [{"slot": s, "alg": _shortest(state, s, empty) if drill == "easiest" else _usual(state, s)} for s in SLOTS if s in empty]
    for p in pairs:
        p["moves"] = len(p["alg"].split())
    out = {"setup": setup, "open": sorted(empty)}
    short = sorted(pairs, key=lambda p: p["moves"])
    if drill == "easiest":
        return {**out, "pairs": pairs, "best": short[0]["slot"]} if short[1]["moves"] - short[0]["moves"] >= 2 else None
    first = rng.choice([p for p in pairs if p["moves"] <= short[0]["moves"] + 2])
    after = _run(state, first["alg"])
    if not 3 <= first["moves"] <= 9 or first["slot"] in _broken(after):
        return None
    out["first"] = {"slot": first["slot"], "alg": first["alg"]}
    others = [s for s in SLOTS if s in empty and s != first["slot"]]
    if drill == "stays":
        rows = [{"slot": s, "stays": _key(after, s) in {_key(_run(state, u), s) for u in TOPS}} for s in others]
        return {**out, "pairs": rows} if len({r["stays"] for r in rows}) == 2 else None
    landed = [s for s in others if _key(after, s) != _key(state, s) and all(k[0] == "U" for k in _key(after, s).split("."))]
    if not landed:
        return None
    slot = rng.choice(landed)
    corner, edge = (k.split("-")[0] for k in _key(after, slot).split("."))
    return {**out, "next": {"slot": slot, "corner": corner, "edge": edge, "alg": _usual(after, slot)}}


def rounds(drill: str, n: int = 10, rng: random.Random | None = None) -> list[dict]:
    rng, out = rng or random.Random(), []
    while len(out) < n:
        r = _round(drill, rng)
        if r:
            out.append(r)
    return out


def records(rows: list[dict]) -> dict:
    """How the last answers in each drill went; the time is the usual one when you were right."""
    out = {}
    for d in DRILLS:
        mine = [r for r in rows if r["case_id"] == d][-RECENT:]
        times = [r["time_ms"] for r in mine if r["ok"]]
        out[d] = {"tries": len(mine), "right": len(times), "ms": median(times) if times else None}
    return out
