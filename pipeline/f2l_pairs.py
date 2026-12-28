"""Compile data/f2l_pairs.json: cases where two F2L pairs go in together for clearly fewer moves than one after the other.

Two kinds. "pseudo": the bottom layer is turned, so one insert solves the corner of one pair with the edge of the other,
and the second insert does the rest. "together": one short R U F L sequence solves both. All four pieces start on top.
The comparison is the shortest way the case finder's own solutions solve the two pairs, in either order.

    python -m pipeline.f2l_pairs        (after pipeline.f2l_finder)"""
from __future__ import annotations

import json
from functools import lru_cache
from itertools import product
from multiprocessing import Pool

from .cube import Cube
from .f2l_finder import (AT, BASE, CROSS, DEPTH, HOME, N, NORMAL, OUT as FINDER, SOLVED, SOLVED_KEY, TAKE_OUT, TOPS, TURN,
                         _broken, _key, _picture, comfortable, cost, tidy)
from .paths import bundle_root
from .scrambles import inverse

OUT = bundle_root() / "data" / "f2l_pairs.json"
SIDES = {"right": ("FR", "BR"), "left": ("FL", "BL"), "front": ("FR", "FL"), "back": ("BR", "BL")}
SAVES, KEEP = 4, 16                                                     # moves saved at least; cases per side and kind


def _run(state: bytes, moves) -> bytes:
    for m in moves:
        state = state.translate(TURN[m])
    return state


def _undo(moves) -> list[str]:
    return inverse(" ".join(moves)).split() if moves else []


def _cross(state: bytes) -> bool:
    return all(state[i] == i for i in CROSS)


def _keys(state: bytes, slots) -> tuple[str, str]:
    return tuple(_key(state, s) for s in slots)


def _on_top(keys) -> bool:
    return all(part[0] == "U" for k in keys for part in k.split("."))


def _halves(state: bytes) -> set[tuple[str, str]]:
    """Which single pieces are home, once the bottom layer is turned back."""
    for d in ("", "D", "D2", "D'"):
        s = state.translate(TURN[d]) if d else state
        if _cross(s):
            return {(slot, kind) for slot, (white, edge, _) in HOME.items() for kind, i in (("corner", white), ("edge", edge)) if s[i] == i}
    return set()


def pseudo(side: str) -> dict:
    slots, found = SIDES[side], {}
    inserts = [(go, mid, back) for s in slots for go, back in TAKE_OUT[s] for mid in TOPS[1:]]
    ds = ["", "D", "D2", "D'"]
    for a, b in product((1, 3), range(1, 4)):                           # D2 first is never shorter to learn than D or D'
        last = ds[-(a + b) % 4]
        for u1, t1, u2, t2 in product(TOPS, inserts, TOPS, inserts):
            word = [m for m in (ds[a], u1, *t1, ds[b], u2, *t2, last) if m]
            state = _run(SOLVED, _undo(word))
            if not _cross(state) or _broken(state) != set(slots):
                continue
            keys = _keys(state, slots)
            if not _on_top(keys):
                continue
            home = _halves(_run(state, [m for m in (ds[a], u1, *t1) if m])) & {(s, k) for s in slots for k in ("corner", "edge")}
            if len(home) == 2 and len({s for s, _ in home}) == 2 == len({k for _, k in home}):
                text = " ".join(word)
                if keys not in found or (cost(text), text) < found[keys][:2]:
                    found[keys] = (cost(text), text, {k: s for s, k in home})
    return found


def _together(first: str) -> dict:
    moves, found = [(f + s, f, TURN[f + s]) for f in "RUFL" for s in ("", "'", "2")], {}
    word, probe = [first], [CROSS[0], CROSS[2], CROSS[4], CROSS[6]]
    a, b, c, d = probe
    sides = {frozenset(v): v for v in SIDES.values()}

    def walk(state: bytes, last: str, left: int) -> None:
        if state[a] == a and state[b] == b and state[c] == c and state[d] == d and _cross(state):
            slots = sides.get(_broken(state))
            if slots and _on_top(keys := _keys(state, slots)):
                alg = tidy(_undo(word))
                if (slots, keys) not in found or (cost(alg), alg) < found[slots, keys]:
                    found[slots, keys] = (cost(alg), alg)
        if left:
            for m, f, table in moves:
                if f != last and not (f == "R" and last == "L"):
                    word.append(m)
                    walk(state.translate(table), f, left - 1)
                    word.pop()

    walk(SOLVED.translate(TURN[first]), first[0], DEPTH - 1)
    return found


@lru_cache(maxsize=None)
def _finder() -> dict:
    return json.loads(FINDER.read_text("utf-8"))["slots"]


def one_by_one(state: bytes, slots) -> str:
    """The shortest the finder's R U F L solutions manage, one pair after the other. The slot of the other pair is empty."""
    best = None
    for first, then in (slots, slots[::-1]):
        e = _finder()[first][_key(state, first)]
        for s in [*e["solutions"], *(x for x in e["empty"] if x["slot"] == then)]:
            if not comfortable(s["alg"]):
                continue
            key = _key(_run(state, s["alg"].split()), then)
            rest = [""] if key == SOLVED_KEY[then] else [x["alg"] for x in _finder()[then][key]["solutions"] if comfortable(x["alg"])]
            for r in rest:
                text = tidy(s["alg"].split() + r.split())
                if best is None or (len(text.split()), cost(text)) < best[0]:
                    best = (len(text.split()), cost(text)), text
    return best[1]


def _both(slots, keys) -> dict:
    """The two single pictures laid over each other; a slot is drawn empty when either picture has it empty."""
    a, b = (_picture(s, k) for s, k in zip(slots, keys))
    out = {}
    for part in ("view", "sides"):
        out[part] = "".join(_blend(x, y, i, part, slots) for i, (x, y) in enumerate(zip(a[part], b[part])))
    return {**out, "flaps": sorted({tuple(f) for f in [*a["flaps"], *b["flaps"]]})}


def _blend(x: str, y: str, i: int, part: str, slots) -> str:
    if x == y:
        return x
    if part == "view" and i < 9 or (i - 9 if part == "view" else i) % 9 < 3:  # the top layer: whichever shows a piece
        return x if y == "X" else y
    return "X"                                                          # lower down: a slot one of the pairs belongs in


def build() -> dict:
    with Pool(6) as pool:
        turned = dict(zip(SIDES, pool.map(pseudo, SIDES)))
        short: dict = {}
        for part in pool.imap_unordered(_together, [f + s for f in "RUFL" for s in ("", "'", "2")]):
            for where, v in part.items():
                if where not in short or v < short[where]:
                    short[where] = v
    out = {}
    for side, slots in SIDES.items():
        kinds = {"pseudo": [(k, c, a, h) for k, (c, a, h) in turned[side].items()],
                 "together": [(k, c, a, None) for (sl, k), (c, a) in short.items() if sl == slots]}
        out[side] = {}
        for kind, rows in kinds.items():
            ranked, seen = [], set()
            for keys, c, alg, home in rows:
                state = _run(SOLVED, _undo(alg.split()))
                single = one_by_one(state, slots)
                saved = len(single.split()) - len(alg.split())
                if saved >= SAVES:
                    ranked.append((-(cost(single) - c), len(alg.split()), alg, keys, single, home, saved, state))
            for _, _, alg, keys, single, home, saved, state in sorted(ranked, key=lambda r: r[:3]):
                turns = {_keys(_run(state, [u] if u else []), slots) for u in TOPS}
                if turns & seen or len(seen) >= KEEP:                   # the same case after a turn of the top is one case
                    continue
                seen.add(keys)
                out[side].setdefault(kind, []).append({"alg": alg, "setup": inverse(alg), "single": single, "saves": saved,
                                                       **({"first": home} if home else {}), **_both(slots, keys)})
            print(side, kind, len(rows), "found,", len(ranked), "save enough,", len(seen), "kept")
    return {"source": "Found by a search with the app's own simulator", "sides": out}


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    for side, kinds in data["sides"].items():
        for kind, rows in kinds.items():
            for r in rows[:4]:
                print(side, kind, r["alg"], "|", r["single"], "|", r.get("first"))
