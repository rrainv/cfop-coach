"""Compile data/f2l_finder.json: for each F2L slot, every place its corner and edge can be, with solutions and a setup.

A position is written "UFR-F.UR-U": the corner's place and the side its white faces, then the edge's place and the side
its front or back colour faces (green or blue). Solutions come from the case library and SpeedCubeDB's advanced F2L,
from a search over short R U F L sequences, and from taking a stuck piece out first. All are checked in tests.

    python -m pipeline.f2l_finder        (about half a minute)"""
from __future__ import annotations

import html
import json
import re
from collections import defaultdict
from multiprocessing import Pool

from .cube import Cube
from .paths import bundle_root
from .scrambles import inverse

OUT = bundle_root() / "data" / "f2l_finder.json"
SLOTS = {"FR": (1, 1), "FL": (-1, 1), "BR": (1, -1), "BL": (-1, -1)}
PAIR = {"FR": "GO", "FL": "GR", "BR": "BO", "BL": "BR"}                 # the front or back colour first
NORMAL = {"U": (0, 1, 0), "D": (0, -1, 0), "F": (0, 0, 1), "B": (0, 0, -1), "R": (1, 0, 0), "L": (-1, 0, 0)}
FACE = {n: f for f, n in NORMAL.items()}
TOPS = ["", "U", "U2", "U'"]
DEPTH = 8                                                               # longest sequence searched
TAKE_OUT = {"FR": [("R", "R'"), ("F'", "F")], "FL": [("L'", "L"), ("F", "F'")], "BR": [("R'", "R")], "BL": [("L", "L'")]}

# ---- the cube as a permutation: state[i] is where the sticker that belongs at i is now
BASE = Cube.solved().stickers
N = len(BASE)
POS = {(p, n): i for i, (p, n, _) in enumerate(BASE)}
AT = defaultdict(list)
for _i, (_p, _n, _c) in enumerate(BASE):
    AT[_p].append(_i)
SOLVED = bytes(range(N))


def _table(move: str) -> bytes:
    return bytes([POS[p, n] for p, n, _ in Cube(BASE).apply([move]).stickers] + list(range(N, 256)))


TURN = {f + s: _table(f + s) for f in "RUFLDB" for s in ("", "'", "2")}
HOME = {}                                                               # slot -> its white sticker, then the edge's two
for _s, (_x, _z) in SLOTS.items():
    HOME[_s] = (POS[(_x, -1, _z), NORMAL["D"]], POS[(_x, 0, _z), NORMAL[_s[0]]], POS[(_x, 0, _z), NORMAL[_s[1]]])
PIECES = {s: AT[(x, -1, z)] + AT[(x, 0, z)] for s, (x, z) in SLOTS.items()}
CROSS = [i for p in ((0, -1, 1), (0, -1, -1), (1, -1, 0), (-1, -1, 0)) for i in AT[p]]


def _slot_of(p) -> str:
    """The slot a place belongs to, or "" on top."""
    return "" if p[1] == 1 else next(s for s, xz in SLOTS.items() if xz == (p[0], p[2]))


def _place(p) -> str:
    return "".join(f for f, on in (("U", p[1] == 1), ("D", p[1] == -1), ("F", p[2] == 1), ("B", p[2] == -1),
                                   ("R", p[0] == 1), ("L", p[0] == -1)) if on)


_NAME = [f"{_place(p)}-{FACE[n]}" for p, n, _ in BASE]
_INDEX = {name: i for i, name in enumerate(_NAME)}


def _key(state: bytes, slot: str) -> str:
    white, edge, _ = HOME[slot]
    return f"{_NAME[state[white]]}.{_NAME[state[edge]]}"


SOLVED_KEY = {s: _key(SOLVED, s) for s in SLOTS}


def stuck(slot: str, key: str) -> set[str]:
    """The other slots that hold a piece of this pair."""
    return {_slot_of(BASE[_INDEX[k]][0]) for k in key.split(".")} - {"", slot}


def _broken(state: bytes) -> frozenset:
    return frozenset(s for s, idx in PIECES.items() if any(state[i] != i for i in idx))


def state_of(cube: Cube) -> bytes:
    pieces: dict = defaultdict(dict)
    for p, n, c in cube.held().stickers:
        pieces[p][c] = POS[p, n]
    where = {frozenset(m): m for m in pieces.values()}
    return bytes(where[frozenset(BASE[j][2] for j in AT[p])][c] for p, _, c in BASE)


def position(cube: Cube, slot: str) -> str:
    return _key(state_of(cube), slot)


def finished(cube: Cube) -> set[str]:
    return set(SLOTS) - _broken(state_of(cube))


def cross_done(cube: Cube) -> bool:
    s = state_of(cube)
    return all(s[i] == i for i in CROSS)


# ---- ranking
def cost(alg: str, place: float = 0) -> float:
    """Fewest moves first; what makes a sequence awkward counts as extra moves. ``place`` is its rank at the source."""
    extra = {**dict.fromkeys("xyz", 3), "B": 2.5, **dict.fromkeys("SEb", 1.5), **dict.fromkeys("Dud", 1), **dict.fromkeys("MrlfF", .6)}
    toks = alg.split()
    half = {"R": .4, "L": 1, "F": 1, "D": 1}                              # half turns of a side are slow; U2 is not
    return len(toks) + sum(extra.get(m[0], 0) + half.get(m[0], 0) * m.endswith("2") for m in toks) + .4 * min(place, 3)


SEARCHED, TAKEN_OUT = 3, .5                                             # a searched alg has not been picked by any cuber
comfortable = lambda alg: {m[0] for m in alg.split()} <= set("RUFL")


def tidy(moves: list[str]) -> str:
    """R R' is nothing, R' R' is R2, and the last turn of the top is left out."""
    out: list[str] = []
    for m in moves:
        if out and m[0] in "RUFLDB" and out[-1][0] == m[0] and "w" not in m + out[-1]:
            n = sum({"": 1, "2": 2, "'": 3}[x[1:]] for x in (out.pop(), m)) % 4
            if n:
                out.append(m[0] + ["", "", "2", "'"][n])
        else:
            out.append(m)
    while out and (out[-1][0] == "U" and len(out[-1].strip("'2")) == 1 or out[-1][0] == "y"):
        out.pop()
    return " ".join(out)


# ---- the search
def _search(first: str) -> tuple[dict, dict]:
    """Every sequence that starts with ``first`` and ends with the cross whole. Read backwards, each solves something."""
    moves = [(f + s, f, TURN[f + s]) for f in "RUFL" for s in ("", "'", "2")]
    full, empty = defaultdict(dict), defaultdict(dict)
    probe, word = [CROSS[0], CROSS[2], CROSS[4], CROSS[6]], [first]
    a, b, c, d = probe

    def note(found: dict, where, alg: str, keep: int) -> None:
        best = found[where]
        best[alg] = cost(alg)
        if len(best) > keep:
            del best[max(best, key=lambda x: (best[x], x))]

    def walk(state: bytes, last: str, left: int) -> None:
        if state[a] == a and state[b] == b and state[c] == c and state[d] == d and all(state[i] == i for i in CROSS):
            broken = _broken(state)
            if len(broken) < 4:
                alg = None
                for slot in broken:
                    key = _key(state, slot)
                    extra = broken - {slot} - stuck(slot, key)
                    if key == SOLVED_KEY[slot] or len(extra) > 1:
                        continue
                    alg = alg if alg is not None else tidy(inverse(" ".join(word)).split())
                    if not extra:
                        note(full, (slot, key), alg, 5)
                    else:
                        note(empty, (slot, key, *extra), alg, 1)
        if left:
            for m, f, table in moves:
                if f != last and not (f == "R" and last == "L"):
                    word.append(m)
                    walk(state.translate(table), f, left - 1)
                    word.pop()

    walk(SOLVED.translate(TURN[first]), first[0], DEPTH - 1)
    return dict(full), dict(empty)


# ---- what the sources list
def _start(alg: str) -> bytes | None:
    """The position an alg solves, however it has you turn the cube."""
    for k in range(4):
        cube = Cube.solved().apply(["y"] * k).apply(inverse(alg))
        at = {c: n for p, n, c in cube.stickers if p == n}
        if at["G"] == NORMAL["F"] and at["Y"] == NORMAL["U"]:
            return state_of(cube)
    return None


def _listed(alg: str, source: str, place: int, found: dict) -> None:
    alg = re.sub(r"\s+", " ", re.sub(r"[()]", "", alg).replace("’", "'").replace("2'", "2").replace("3'", "").replace("3", "'")).strip()
    alg = re.sub(r"([RLFBUD])w", lambda m: m[1].lower(), alg)           # Rw and r are the same turn
    state = _start(alg)
    if state is None or any(state[i] != i for i in CROSS):
        return
    for turn in TOPS:                                                   # the same alg after a turn of the top
        s = state.translate(TURN[inverse(turn)]) if turn else state
        broken = _broken(s)
        for slot in broken:
            key = _key(s, slot)
            if broken - {slot} <= stuck(slot, key):
                text = tidy(([turn] if turn else []) + alg.split())
                c = cost(text, place)
                if text not in found[slot, key] or found[slot, key][text][0] > c:
                    found[slot, key][text] = (c, source)


def _cubers() -> list[tuple[str, str, int]]:
    """(alg, source, rank there) from the sheets cubers made: Viktor Danilov's Expert F2L and Brant Holbein's ZZ F2L."""
    raw, out = bundle_root() / "data/raw", []
    for case in json.loads((raw / "expert_f2l.json").read_text("utf-8")):
        for slot in ("fr", "fl", "br", "bl"):
            for group in case.get(slot) or []:
                out += [(a["alg"], "expert", 0 if a["isGood"] else 1) for c in group["cases"] for a in c["algs"] if "+" not in a["alg"]]
    for cell in re.findall(r'<td class="s[^"]*"[^>]*>(.*?)</td>', (raw / "zz_f2l.html").read_text("utf-8"), re.S):
        for place, line in enumerate(re.split(r"<br\s*/?>", cell) if "<img" not in cell else []):
            line = html.unescape(re.sub(r"<.*?>", "", line)).replace("(CO)", "").strip()
            if re.fullmatch(r"[RUFLDBMESrufldbxyzw'’2 ]+", line) and len(line.split()) > 2:
                out.append((line, "zz", place))
    return out


# ---- the picture
def _picture(slot: str, key: str) -> dict:
    from .slots import _SIDES
    cube_at = _INDEX[key.split(".")[0]], _INDEX[key.split(".")[1]]
    white, edge, other = HOME[slot]
    colour = {}
    # the corner's three stickers keep their order around the corner, so the white one fixes the other two
    for m in _corner_turns(slot):
        if m[white] == cube_at[0]:
            colour.update({at: BASE[i][2] for i, at in m.items()})
    here = AT[BASE[cube_at[1]][0]]
    colour[cube_at[1]] = BASE[edge][2]
    colour[next(i for i in here if i != cube_at[1])] = BASE[other][2]
    hide = stuck(slot, key) | {slot}
    seen = Cube([(p, n, colour.get(i) or (c if p == n or (p[1] <= 0 and not (p[0] and p[2] and _slot_of(p) in hide)) else "X"))
                 for i, (p, n, c) in enumerate(BASE)])
    flaps = sorted({(_SIDES[n][0], _SIDES[n][1](p)) for i in colour for p, n, _ in [BASE[i]] if p[1] == 1 and n in _SIDES})
    return {"view": seen.view27(), "sides": seen.back_left_full(), "flaps": flaps}


_TURNS: dict = {}


def _corner_turns(slot: str) -> list[dict]:
    """Every way the slot's corner can sit anywhere: home sticker -> where it is."""
    if slot not in _TURNS:
        home, seen, todo = AT[BASE[HOME[slot][0]][0]], {}, [SOLVED]
        while todo:
            s = todo.pop()
            k = tuple(s[i] for i in home)
            if k not in seen:
                seen[k] = dict(zip(home, k))
                todo += [s.translate(TURN[m]) for m in "RUFLDB"]
        _TURNS[slot] = list(seen.values())
    return _TURNS[slot]


def _all_keys(slot: str) -> list[str]:
    corners = [n for n in _NAME if len(n) == 5]
    edges = [f"{e}-{f}" for e in ("UF", "UR", "UB", "UL", "FR", "FL", "BR", "BL") for f in e]
    return [k for c in corners for e in edges if (k := f"{c}.{e}") != SOLVED_KEY[slot]]


# ---- building
def _take_out(slot: str, key: str, solved: dict) -> list[tuple[float, str]]:
    """Free a stuck piece with one insert undone, then solve what is left. The pair's own slot can be used the same way."""
    out, held = [], stuck(slot, key)
    corner, edge = (_INDEX[k] for k in key.split("."))
    for at in held or {slot}:
        for go, back in TAKE_OUT[at]:
            for first in TOPS:
                for mid in TOPS[1:]:
                    moves, c, e = ([first] if first else []) + [go, mid, back], corner, edge
                    for m in moves:
                        c, e = TURN[m][c], TURN[m][e]
                    then = f"{_NAME[c]}.{_NAME[e]}"
                    if then != key and stuck(slot, then) <= held:
                        for alg, (_, source) in solved.get((slot, then), {}).items():
                            if comfortable(alg):
                                text = tidy(moves + alg.split())
                                out.append((cost(text) + (SEARCHED if source == "search" else TAKEN_OUT), text))
    return sorted(set(out))[:6]


def build() -> dict:
    from .ingest import parse_page
    from .scrambles import dataset
    cases, found = dataset()["stages"]["f2l"], defaultdict(dict)
    for c in cases:
        for info in c["slots"].values():
            for place, i in enumerate(info["algs"]):
                _listed(c["algs"][i]["alg"], "library", place, found)
    for c in parse_page((bundle_root() / "data/raw/AdvancedF2L.html").read_text("utf-8")):
        for algs in c.algs.values():
            for place, alg in enumerate(algs[:6]):
                _listed(alg, "speedcubedb", place, found)
    for c in parse_page((bundle_root() / "data/raw/FRUF.html").read_text("utf-8")):
        for algs in c.algs.values():                                    # these start after an F, so that turn goes in front
            for place, alg in enumerate(algs[:4]):
                _listed(f"F {alg}", "speedcubedb", place, found)
    for alg, source, place in _cubers():
        _listed(alg, source, place, found)
    empty: dict = defaultdict(dict)
    with Pool(6) as pool:
        for full, spare in pool.imap_unordered(_search, sorted(TURN.keys() - {f + s for f in "DB" for s in ("", "'", "2")})):
            for where, algs in full.items():
                for alg, c in algs.items():
                    found[where].setdefault(alg, (c + SEARCHED, "search"))
            for where, algs in spare.items():
                empty[where].update(algs)
    order = sorted(((s, k) for s in SLOTS for k in _all_keys(s)), key=lambda t: len(stuck(*t)))
    for _ in range(2):                                                  # the second round uses what the first one found
        for slot, key in order:
            if stuck(slot, key) or not any(map(comfortable, found[slot, key])):
                for c, alg in _take_out(slot, key, found):
                    if alg not in found[slot, key]:
                        found[slot, key][alg] = (c, "takeout")

    case_at = {}
    for c in cases:
        for slot, info in c["slots"].items():
            for turn in TOPS:
                case_at[slot, position(Cube.solved().apply(f"{info['setup']} {turn}"), slot)] = str(c["id"])
    out: dict = {s: {} for s in SLOTS}
    for slot, key in order:
        ranked = sorted((c, len(a.split()), a, src) for a, (c, src) in found[slot, key].items())
        if not ranked:
            raise SystemExit(f"no solution for {slot} {key}")
        keep = ranked[:4]
        easy = next((r for r in ranked if comfortable(r[2])), None)
        if easy and easy not in keep:
            keep = [*ranked[:3], easy]
        plain = min((r for r in ranked if {m[0] for m in r[2].split()} <= set("RUFLDB")),
                    key=lambda r: (not comfortable(r[2]), cost(r[2]), r[2]))
        most = len(keep[0][2].split()) - 2
        spare = sorted((cost(a), a, s) for s in SLOTS if s != slot for a in empty.get((slot, key, s), {}) if len(a.split()) <= most)
        out[slot][key] = {"solutions": [{"alg": a, "source": src} for _, _, a, src in keep], "setup": inverse(plain[2]),
                          "empty": [{"alg": a, "slot": s} for _, a, s in spare], **_picture(slot, key),
                          **({"case": case_at[slot, key]} if (slot, key) in case_at else {})}
    return {"source": "SpeedCubeDB, Viktor Danilov's Expert F2L, Brant Holbein's ZZ F2L, and a search with the app's own simulator", "slots": out}


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print({s: len(v) for s, v in data["slots"].items()}, OUT.stat().st_size, "bytes")
