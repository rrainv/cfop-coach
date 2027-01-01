"""Builds data/skewb_cases.json: the Skewb with one layer solved, held at the bottom, as three sets:
"corners"  Pi and Peanut: bring the four upper corners right, the centres may stay wrong,
"centres"  the corners are right, only centres are left,
"all"      corners and centres in one alg.
Each case with algs, a clue and how often it comes up.

The names and listed algs come from SpeedCubeDB's page "Sarah's Advanced", saved in data/raw/; every one is checked
here, and those that solve something else are left out and printed. The other algs are found by our own search.
Algs and setups are in the "scdb" notation (see skewb.py); only drill() gives a scramble in WCA letters.
Run: python -m pipeline.skewb_cases"""
from __future__ import annotations

import json
import sys
from collections import Counter
from functools import lru_cache
from itertools import combinations, product
from pathlib import Path

from . import own_puzzles, clue_words, skewb

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "skewb_cases.json"
WHOLE = ("", "y", "y'", "y2")
SETS = ("corners", "centres", "all", "twist-corners", "twist")
TWIST = ("twist-corners", "twist")                                           # the sets of small_packs.py: no whole layer
PATTERNS = ("Pi", "Peanut")
FROM_WCA = {"R": "r", "U": "B", "L": "l", "B": "b"}                          # the same corners under their other letters
_DOWN = skewb.CENTRE["D"]


def join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


def bare(alg: str) -> str:
    """The alg without turns of the whole puzzle around the upright before it, and any rotations after it."""
    t = skewb.parse(alg, "scdb")
    while t and t[0][0] == "y":
        t.pop(0)
    while t and t[-1][0] in "xyz":
        t.pop()
    return " ".join(t)


def play(alg: str, s: tuple | None = None) -> tuple:
    return skewb.play(alg, s, "scdb")


def length(alg: str) -> int:
    return skewb.length(alg, "scdb")


# ---------------- which case it is ----------------
def _on(f: str) -> list[int]:
    """The stickers that are solved when the layer on this side is."""
    v = skewb.corner(f)
    return [i for i, (p, n) in enumerate(skewb.KEYS) if sum(a * b for a, b in zip(p, v)) > 0 and any(p[j] and not v[j] for j in range(3)) or n == v]


def _groups(f: str) -> list[list[int]]:
    by = {}
    for i in _on(f):
        by.setdefault(skewb.KEYS[i][1], []).append(i)
    return list(by.values())


_LAYER = {f: _groups(f) for f in skewb.FACES}


def layer(s: tuple, f: str = "D") -> bool:
    """Is the layer on this side solved: its face and the band of stickers around it?"""
    return all(len({s[i] for i in g}) == 1 for g in _LAYER[f])


def _turned(s: tuple, where: tuple) -> tuple:
    out = [""] * 30
    for i, j in enumerate(where):
        out[j] = s[i]
    return tuple(out)


# for the layer at the bottom: a sticker of its face, then one of its band on the front, right, back and left
_BAND = [_DOWN] + [5 * skewb.FACES.index(f) + 3 for f in "FRBL"]


def plain(s: tuple) -> tuple:
    """The same position, layer at the bottom, painted as if the layer were white with green in front."""
    to = {s[i]: c for i, c in zip(_BAND, "WGOBR")}
    return tuple(to.get(c, "Y") for c in s)


def key(s: tuple) -> str:
    """One name for a last layer, whichever face it is on, whatever its colour and however it is turned."""
    found = [plain(t) for _, where in skewb.rotations() if layer(t := _turned(s, where))]
    return "".join(min(found))


def _states() -> list[tuple]:
    """Every last layer there is, once for each way it can be: the white layer at the bottom, green in front."""
    corners, centres, _, _ = skewb._tables()
    base = skewb.play("z2")
    top = [c for c in corners if c[:4] == (0, 3, 6, 9)]                      # the four upper corners at home
    z2 = skewb._ROT["z2"]
    out = []
    for c in top:
        s = [""] * 30
        for name, piece in zip(skewb.CORNERS, c):
            home, t = skewb.CORNERS[piece // 3], piece % 3
            for i, slot in enumerate(skewb.SLOTS[name]):
                s[slot] = skewb._HOME[home][(i - t) % 3]
        for z in centres:
            if z[0] != "W":
                continue
            for f, colour in zip(skewb.FACES, z):
                s[skewb.CENTRE[f]] = colour
            out.append(plain(_turned(tuple(s), z2)))
    assert base and out
    return out


def fits(start: str | tuple, alg: str, goal=skewb.solved) -> str | None:
    """The turn of the whole puzzle that brings the picture to where the alg starts, or None when it does not do the job.
    A turn around the upright when one will do."""
    s = play(start) if isinstance(start, str) else start
    for y in (*WHOLE, *(r for r, _ in skewb.rotations())):
        if goal(play(join(y, alg), s)):
            return y
    return None


def corners_done(s: tuple) -> bool:
    """A layer solved and all eight corners right, wherever the centres are."""
    return all(len({s[5 * f + i] for i in (0, 1, 3, 4)}) == 1 for f in range(6)) and any(layer(s, f) for f in skewb.FACES)


_UPPER = [i for i, (p, _) in enumerate(skewb.KEYS) if p[1] == 1 and all(p)]   # the twelve stickers of the upper corners


def upper(s: tuple) -> str:
    """How the upper corners look, on a picture with the layer at the bottom."""
    return "".join(s[i] for i in _UPPER)


def pattern(s: tuple) -> str:
    """One name for the way the upper corners are turned, however the puzzle is held around the upright."""
    return min(upper(plain(skewb.play(y, s))) for y in WHOLE)


def held_for(s: tuple, alg: str, goal=skewb.solved) -> tuple[str, str] | None:
    """For a picture with its layer at the bottom: the turn around the upright, and the alg written from there.
    The listed algs expect the layer in all sorts of places, so the rotations in front of them are worked out again."""
    words = skewb.parse(alg, "scdb")
    while words and words[0][0] in "xyz":
        words.pop(0)
    body = " ".join(words)
    needs = [_turned(skewb.play(""), w) for _, w in skewb.rotations() if goal(play(body, _turned(s, w)))]
    if not needs:
        return None
    ways = []
    for n, y in enumerate(WHOLE):
        here = _turned(skewb.play(""), dict(skewb.rotations()).get(y, tuple(range(30))))
        for rest, w in skewb.rotations():
            if _turned(here, w) in needs:
                ways.append((len(rest.split()), n, y, rest))
    _, _, y, rest = min(ways)
    return y, join(rest, body)


# ---------------- the clue ----------------
_THE = {"G": "F", "O": "R", "B": "B", "R": "L", "Y": "U", "W": "D"}          # which side has this colour
_COLOUR = {"F": "the front's colour", "U": "yellow", "R": "the right side's colour", "B": "the back's colour",
           "L": "the left side's colour"}
_SHORT = {"F": "the front's", "U": "yellow", "R": "the right's", "B": "the back's", "L": "the left's"}
_CENTRES = (("F", "front", 0), ("U", "top", 1), ("R", "right", 2))           # the centres you see, the front first
_UP = (("front left", "UFL"), ("front right", "UFR"), ("back right", "UBR"), ("back left", "UBL"))
# for each side you see: the words for the corners that show on it
_SIDES = (("F", "in front", {"UFL": "at the left", "UFR": "at the right"}),
          ("R", "on the right", {"UFR": "at the near end", "UBR": "at the far end"}))


def _yellow(s: tuple) -> set:
    """(upper corner, side) for the yellow stickers you see."""
    faces = ((name, next(skewb.FACES[i // 5] for i in skewb.SLOTS[name] if s[i] == "Y")) for _, name in _UP)
    return {(name, f) for name, f in faces if f in "UFR"}


def yellow_words(mine: set, only: bool = False) -> str:
    """Words for some of the yellow stickers. `only`: these are all there are to be seen."""
    said = []
    for face, words, ends in _SIDES:
        at = [w for name, w in ends.items() if (name, face) in mine]
        if at:
            said.append(f"{words} {'at both ends' if len(at) == 2 else at[0]}")
    up = [words for words, name in _UP if (name, "U") in mine]
    if up:
        said.append("on top at the " + (up[0] if len(up) == 1 else ", ".join(up[:-1]) + " and " + up[-1]))
    if not said:
        raise ValueError("no yellow to be seen")
    start = "The only yellow is " if only else "Yellow "
    return start + (", ".join(said[:-1]) + " and " if len(said) > 1 else "") + said[-1] + "."


def corner_clue(s: tuple, others: list[tuple] = ()) -> str:
    """Where yellow shows on the four upper corners, from the front, the right and the top. It says when that is all
    there is, so that another way of turning the corners with more yellow does not fit."""
    mine = _yellow(s)
    return yellow_words(mine, only=any(mine < _yellow(o) for o in others))


def _say(facts: list[tuple]) -> str:
    """"The front and top centres trade places." `facts`: (side it is on, word, side it belongs to)."""
    pairs = [(a, b) for a, b in combinations(facts, 2) if a[2] == b[0] and b[2] == a[0]]
    out = [f"The {a[1]} and {b[1]} centres trade places." for a, b in pairs]
    rest = [f for f in facts if not any(f in p for p in pairs)]
    said = []
    for at, word, to in rest:
        who = f"the {word}" + ("" if said else " centre")
        if at == to:
            said.append(f"{who} is home")
        elif said and "home" not in said[-1]:                                # "... colour, the top the front's"
            said.append(f"{who} {_SHORT[to]}")
        else:
            said.append(f"{who} shows {_COLOUR[to]}")
    if said:
        text = ", ".join(said)
        out.append(text[0].upper() + text[1:] + ".")
    return " ".join(out)


_FROM = {"F": "front", "U": "top", "R": "right", "B": "back", "L": "left"}


def centre_list(facts: list[tuple]) -> str:
    """The short way to say the same, where the corners take the words: "Centres: front from the left, top home"."""
    said = [f"{word} home" if at == to else f"{word} from {_FROM[to]}" for at, word, to in facts]
    return "Centres: " + ", ".join(said) + "."


def clue(s: tuple, others: list[tuple], short: bool = False) -> str:
    """As few of the centres you see as tell this picture from the others, front first."""
    mine = []
    for f, word, rank in _CENTRES:
        i = skewb.CENTRE[f]
        mine.append((rank, (f, word, _THE[s[i]]), sum(1 << n for n, o in enumerate(others) if o[i] == s[i])))
    for size in range(1, len(mine) + 1):
        found = []
        for c in combinations(mine, size):
            left = (1 << len(others)) - 1
            for m in c:
                left &= m[2]
            if not left:
                found.append((sum(m[0] for m in c), [m[1] for m in c]))
        if found:
            return (centre_list if short else _say)(min(found)[1])
    raise ValueError("nothing tells this case apart")


def write_clues(cases: list[dict]) -> None:
    """The clue of every picture of the three sets of the listed cases, from the pictures."""
    views = {c["id"]: [skewb.state(c["net"])] + [skewb.state(a["net"]) for a in c["angles"]] for c in cases}
    solved = [plain(skewb.play(join("z2", y))) for y in WHOLE]
    named = {pattern(views[c["id"]][0]): c["name"] for c in cases if c["set"] == "corners"}

    def say(c: dict, s: tuple) -> str:
        if c["set"] == "corners":
            return corner_clue(s, [v for o in cases if o["set"] == "corners" and o is not c for v in views[o["id"]]])
        others = [v for o in cases if o["set"] == c["set"] and o["id"] != c["id"] for v in views[o["id"]]]
        if c["set"] == "centres":
            return clue(s, others + solved)
        # one alg for all: you see the corners, so only the cases with the corners the same way round count
        return f"{named[pattern(s)]}. {clue(s, [v for v in others if upper(v) == upper(s)])}"

    for c in cases:
        for holder, s in zip([c, *c["angles"]], views[c["id"]]):
            holder["clue"] = say(c, s)


# ---------------- all of it ----------------
def _ease(alg: str) -> tuple:
    """Rather r and B than the other two, and few different letters."""
    t = alg.split()
    return sum(m[0] in "lb" for m in t), len({m[0] for m in t}), alg


def _solver(s: tuple) -> tuple[int, list[str]]:
    got = skewb.solve(skewb.faces(s))
    algs = [" ".join(FROM_WCA[m[0]] + m[1:] for m in x.split()) for x in got["solutions"]]
    return got["moves"], sorted(algs, key=_ease)


def _triggers(alg: str) -> int:
    return sum(m[0] in skewb.MACRO for m in skewb.parse(alg, "scdb"))


def _learn(alg: str) -> tuple:
    """A good one to learn first: the fewest triggers when it has any, otherwise the shortest."""
    n = _triggers(alg)
    return (0, n, length(alg)) if n else (1, 0, length(alg))


def _way(s: tuple, alg: str) -> tuple:
    """The positions an alg goes through, however the puzzle is held: two algs with the same way are one alg written twice."""
    out, last = [], None
    for m in alg.split():
        s = play(m, s)
        seen = min(skewb.play(r, s) if r else s for r, _ in skewb.rotations())
        if seen != last:                                     # turning the whole puzzle is no step
            out.append(seen)
            last = seen
    return tuple(out)


def _algs(c: dict, s: tuple, listed: list[str]) -> list[dict]:
    least, quick = _solver(s)
    out = []
    for turn, alg in (held_for(s, a) for a in listed):
        assert skewb.solved(play(join(turn, alg), s)), (c["name"], alg)
        if any(a["alg"] == alg for a in out):
            continue
        out.append({"alg": alg, "turn": turn, "last": "", "moves": length(alg), "shortest": length(alg) == least, "from": "scdb"})
    if not any(a["shortest"] for a in out):
        for alg in quick[:2]:
            out.append({"alg": alg, "turn": fits(s, alg), "last": "", "moves": least, "shortest": True, "from": "solver"})
    if len(out) == 1:                                        # somebody who does not like the only one gets another way, as short as it can be
        ways = {_way(s, join(out[0]["turn"], out[0]["alg"]))}
        for alg in quick:
            way = _way(s, join(fits(s, alg), alg))
            if way not in ways and len(ways) < 3:
                ways.add(way)
                out.append({"alg": alg, "turn": fits(s, alg), "last": "", "moves": least, "shortest": True, "from": "solver"})
    return out


def _corner_algs(s: tuple) -> list[tuple[str, str]]:
    """The shortest ways, written with S and H and turns of the whole puzzle, to bring the upper corners right."""
    triggers, between = ("S", "H", "S'", "H'"), ("", "y", "y'", "y2", "z", "z'", "z2")
    for size in range(1, 5):
        found = []
        for t in product(triggers, repeat=size):
            for r in product(between, repeat=size - 1):
                body = join(*(x for pair in zip(t, (*r, "")) for x in pair))
                got = held_for(s, body, corners_done)
                if got:
                    found.append(got)
        if found:
            found.sort(key=lambda f: (len(f[1].split()) + bool(f[0]), bool(f[0]), f[1].count("'"), f[1]))
            return list(dict.fromkeys(found))[:3]
    raise ValueError("no way with four triggers")


def _listed(raw: Path) -> tuple[dict, dict, list]:
    """From the page: for every case that can be told, its key and its good algs; its group; and what was left out."""
    from .ingest import parse_page
    found, groups, out = {}, {}, []
    for p in parse_page((raw / "skewb_SarahsAdvanced.html").read_text("utf-8")):
        good = []
        for alg in (a for v in p.algs.values() for a in v):
            try:
                t = bare(alg)
            except ValueError:
                out.append((p.name, alg, "letters not understood"))
                continue
            s = play(skewb.undo(t, "scdb"), skewb.play("z2"))
            if any(layer(_turned(s, w)) for _, w in skewb.rotations()):
                good.append((key(s), t, alg))
            else:
                out.append((p.name, alg, "no layer is solved before it"))
        if not good:
            continue
        # the case most of its algs solve; those without S and H decide where there are any
        sure = [g for g in good if not _triggers(g[1])] or good
        k = Counter(g[0] for g in sure).most_common(1)[0][0]
        out += [(p.name, a, "solves another case") for g, _, a in good if g != k]
        groups[p.name] = " ".join(p.subgroup.replace("+", " + ").split())
        found[p.name] = k, list(dict.fromkeys(t for g, t, _ in good if g == k))
    return found, groups, out


def build(raw: Path = ROOT / "data" / "raw") -> dict:
    listed, groups, left = _listed(raw)
    for row in left:
        print("left out:", *row, sep="  ")
    states = _states()
    size = Counter(key(s) for s in states)
    done = key(skewb.play(""))
    by_key: dict[str, dict] = {}
    for name, (k, algs) in listed.items():
        if k == done:
            continue
        if k in by_key:
            print("same case twice:", by_key[k]["name"], name)
            by_key[k]["also"].append(name)
            by_key[k]["listed"] += [a for a in algs if a not in by_key[k]["listed"]]
            continue
        by_key[k] = {"name": name, "group": groups[name], "also": [], "listed": list(algs)}
    extra = sorted((k for k in size if k != done and k not in by_key), key=lambda k: (skewb.solve(skewb.faces(tuple(k)))["moves"], k))
    for n, k in enumerate(extra, 1):
        by_key[k] = {"name": f"Extra {n}", "group": "Without a listed alg", "also": [], "listed": []}

    # which way of turning the corners is Pi and which Peanut: as the groups of the listed cases say
    right = pattern(skewb.play("z2"))
    votes = Counter((pattern(tuple(k)), c["group"].split()[0]) for k, c in by_key.items() if c["group"].split()[0] in PATTERNS)
    print("corner patterns by group:", sorted((w, n, p == right) for (p, w), n in votes.items()))
    named = {w: max((n, p) for (p, w2), n in votes.items() if w2 == w)[1] for w in PATTERNS}
    assert len({*named.values(), right}) == 3, named

    # the corner cases: their algs first, because the way they are held is the way the other pictures are held
    cases, hold = [], {}
    for word, pat in named.items():
        s = next(s for s in states if upper(s) == pat)
        s = plain(skewb.play(_corner_algs(s)[0][0], s))
        ways = _corner_algs(s)
        hold[pat] = upper(s)
        cases.append({"id": f"corners-{word.lower()}", "set": "corners", "group": "The upper corners", "name": word, "also": [],
                      "odds": sum(pattern(t) == pat for t in states), "picture": s, "listed": ways})

    for k, c in by_key.items():
        algs = sorted(c.pop("listed"), key=_learn)
        s = tuple(k)
        pat = pattern(s)
        sid = "centres" if pat == right else "all"
        word = next((w for w, p in named.items() if p == pat), "")
        first = c["group"].split()[0]
        if first in PATTERNS and first != word or c["group"] in ("L4C", "L5C") and word:
            print("group does not fit its corners:", c["name"], c["group"], word or "corners right")
        if sid == "all":                                     # the corners held as in their own case
            s = next(t for y in WHOLE if upper(t := plain(skewb.play(y, s))) == hold[pat])
        elif algs:                                           # turn the picture to where the first alg starts
            s = plain(skewb.play(held_for(s, algs[0])[0], s))
        cases.append({"id": f"{sid}-{'-'.join(c['name'].lower().split())}", "set": sid, "group": c["group"], "name": c["name"],
                      "also": c["also"], "odds": size[k], "picture": s, "listed": algs})
    cases.sort(key=lambda c: SETS.index(c["set"]))

    views = {c["id"]: [plain(skewb.play(y, c["picture"])) if y else c["picture"] for y in WHOLE] for c in cases}

    for c in cases:
        s, algs = c.pop("picture"), c.pop("listed")
        front = skewb.written(skewb.faces(s))
        turn = next(r for r, _ in skewb.rotations() if skewb.play(join(r, front)) == s)
        c["setup"] = join(turn, *(FROM_WCA[m[0]] + m[1:] for m in front.split()))
        c["net"] = skewb.faces(s)
        c["clue"] = ""
        c["angles"] = [{"turn": y, "net": skewb.faces(v), "clue": ""} for y, v in zip(WHOLE[1:], views[c["id"]][1:])]
        if c["set"] == "corners":
            c["algs"] = [{"alg": alg, "turn": y, "last": "", "moves": length(alg), "shortest": False, "from": "app"} for y, alg in algs]
        else:
            c["algs"] = _algs(c, s, algs)
    write_clues(cases)
    return {"source": "speedcubedb.com/a/Skewb", "notation": "scdb", "cases": cases}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    read = lambda name: json.loads((bundle_root() / "data" / name).read_text("utf-8"))
    main = read("skewb_cases.json")
    return {**main, "cases": main["cases"] + read("skewb_packs.json")["cases"]}       # the extra sets of small_packs.py


@lru_cache(None)
def _fixed() -> dict[str, dict]:
    return {c["id"]: c for c in load()["cases"]}


def by_id() -> dict[str, dict]:
    """Every case of the library, and the ones you made yourself."""
    return own_puzzles.with_own("skewb", _fixed())


@lru_cache(None)
def _keys() -> dict:
    return {key(skewb.state(c["net"])): c["id"] for c in load()["cases"] if c["set"] in ("centres", "all")}


@lru_cache(None)
def _corner_keys() -> dict:
    return {upper(skewb.state(c["net"])): c["id"] for c in load()["cases"] if c["set"] == "corners"}


def _goal(c: dict):
    return corners_done if c["set"] in ("corners", "twist-corners") else skewb.solved


# as _BAND, from corners that are not the twisted one at the front right
_TWIST_BAND = [_DOWN] + [5 * skewb.FACES.index(f) + i for f, i in (("F", 3), ("R", 4), ("B", 3), ("L", 3))]


def twist_plain(s: tuple) -> tuple:
    """plain() for a layer whose front right corner is twisted."""
    to = {s[i]: c for i, c in zip(_TWIST_BAND, "WGOBR")}
    return tuple(to.get(c, "Y") for c in s)


def twist_kind(s: tuple) -> tuple:
    """Where the white of the twisted corner shows, and the upper corners."""
    front = next(i for i in skewb.SLOTS["DFR"] if skewb.KEYS[i][1] == skewb._N["F"])
    return ("front" if s[front] == "W" else "right"), upper(s)


@lru_cache(None)
def _twisted() -> tuple[tuple, ...]:
    from .small_packs import twisted_states
    return tuple(s for _, s in twisted_states())


@lru_cache(None)
def _twist_keys() -> tuple[dict, dict]:
    cases = load()["cases"]
    return ({twist_kind(skewb.state(c["net"])): c["id"] for c in cases if c["set"] == "twist-corners"},
            {skewb.state(c["net"]): c["id"] for c in cases if c["set"] == "twist"})


def which(sides: dict) -> list[dict]:
    """The cases on this puzzle, however it is held: which colour goes to the bottom and which in front, and the first alg.
    With the corners still to do there are two ways: the corners first, or all at once."""
    skewb.solve(sides, 1)                                                    # a Problem for colours no Skewb can show
    s = skewb.state(sides)
    out, seen = [], set()
    if skewb.solved(s):
        return out
    known = set(_twisted())
    for _, where in skewb.rotations():
        t = _turned(s, where)
        q = twist_plain(t)
        if q in known:
            corners, full = _twist_keys()
            for cid in (corners.get(twist_kind(q)), full.get(q)):
                if cid and (cid, t[_DOWN]) not in seen:
                    seen.add((cid, t[_DOWN]))
                    c = by_id()[cid]
                    a = c["algs"][0]
                    out.append({"case": cid, "set": c["set"], "bottom": skewb.WORD[t[_DOWN]], "front": skewb.WORD[t[_TWIST_BAND[1]]],
                                "net": skewb.faces(t), "alg": a["alg"], "turn": a["turn"], "last": ""})
        if not layer(t):
            continue
        p = plain(t)
        for cid in (_corner_keys().get(upper(p)), _keys().get(key(t))):
            if not cid:
                continue
            c = by_id()[cid]
            # held as pictured: for the corners only the corners have to look like the picture
            same = c["set"] == "corners" or p == skewb.state(c["net"])
            if not same or (cid, t[_DOWN]) in seen:
                continue
            seen.add((cid, t[_DOWN]))
            a = c["algs"][0]
            out.append({"case": cid, "set": c["set"], "bottom": skewb.WORD[t[_DOWN]], "front": skewb.WORD[t[_BAND[1]]],
                        "net": skewb.faces(t), "alg": a["alg"], "turn": a["turn"], "last": ""})
    return sorted(out, key=lambda w: SETS.index(w["set"]))


def check(cid: str, alg: str) -> dict | None:
    """The turn an alg of your own needs from the picture, or None when it does not do the case."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.check("skewb", c, alg)
    turn = fits(c["setup"], alg, _goal(c))
    return None if turn is None else {"turn": turn, "last": "", "moves": length(alg)}


def drill(cid: str, rng) -> dict:
    """A scramble in WCA letters that leaves this case, from a solved puzzle."""
    c = by_id()[cid]
    if c["set"] == own_puzzles.SET:
        return own_puzzles.drill("skewb", c, rng)
    s = play(c["setup"])
    if c["set"] == "corners":                                                # the centres are anything
        pat = pattern(s)
        s = rng.choice([t for t in _states() if pattern(t) == pat])
    elif c["set"] == "twist-corners":
        kind = twist_kind(s)
        s = rng.choice([t for t in _twisted() if twist_kind(t) == kind])
    s = skewb.play(rng.choice(WHOLE), s)
    return {"case": cid, "scramble": skewb.written(skewb.faces(s), rng, 9)}


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
