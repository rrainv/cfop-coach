"""Splits one typed solve into its CFOP steps: the cross on any colour, each pair, OLL, PLL and the last turn.

The cube is followed move by move on the simulator, and a step ends where its pieces are first in place. Pieces are read
against the centres, so rotations, wide turns and slices need no care. Turns are counted in the slice turn metric: every
face, wide or slice turn is one, a rotation is none."""
from __future__ import annotations

import json
import re
from functools import lru_cache

from . import cross
from .cube import Cube, parse_moves
from .f2l_finder import FACE, NORMAL, _place
from .oll import canonical_mask
from .paths import bundle_root
from .pll import pll_fingerprint

COLOUR = {"Y": "yellow", "W": "white", "G": "green", "B": "blue", "R": "red", "O": "orange"}
OPPOSITE = {"Y": "W", "W": "Y", "G": "B", "B": "G", "R": "O", "O": "R"}
TO_BOTTOM = {"D": "", "U": "x2", "F": "x'", "B": "x", "R": "z", "L": "z'"}      # the rotation that brings a side down
SIDES = ("F", "R", "B", "L")
BRIEF_GAP = 10                                  # moves a finished pair may be out of its slot and still count as done
MOST_MOVES = 400
CLEARLY = {"cross": 3, "pair": 4, "last": 3}    # this many turns over the way beside it is worth a sentence
_MOVE = re.compile(r"(?:[RLUDFB]w?|[rludfbMESxyz])(?:2'|2|3|')?")


class BadInput(ValueError):
    """Text the app cannot read, said so that the word can be found."""


def read(text: str, what: str) -> list[str]:
    """The moves in typed text. Comments after // and line breaks are ignored, a wrong word is named with its place."""
    out: list[str] = []
    for line_no, line in enumerate(str(text).replace("\u2019", "'").replace("\u2018", "'").replace("\u00b4", "'").split("\n"), 1):
        words = re.sub(r"[()\[\],]", " ", line.split("//")[0]).split()
        for word_no, word in enumerate(words, 1):
            at = 0
            while at < len(word):
                m = _MOVE.match(word, at)
                if not m:
                    raise BadInput(f'The {what} has a word that is not a move: "{word[:20]}" (line {line_no}, word {word_no}). '
                                   "Write moves like R U R' U2, with Rw or r for two layers, and x y z for rotations.")
                out += parse_moves(m[0])
                at = m.end()
            if len(out) > MOST_MOVES:
                raise BadInput(f"The {what} is too long: {MOST_MOVES} moves at most.")
    return out


def turns(moves: list[str]) -> int:
    return sum(m[0] not in "xyz" for m in moves)


def rotations(moves: list[str]) -> int:
    return len(moves) - turns(moves)


# ---------------- reading a state ----------------
def _centres(cube: Cube) -> dict:
    return {c: n for p, n, c in cube.stickers if p == n}


def _pieces(cube: Cube) -> dict:
    """Colours of a piece -> {colour: (place, side it faces)}, edges and corners."""
    at: dict = {}
    for p, n, c in cube.stickers:
        if sum(map(abs, p)) > 1:
            at.setdefault(p, {})[c] = (p, n)
    return {frozenset(m): m for m in at.values()}


def _home(cube: Cube) -> set[frozenset]:
    """The pieces that are where they belong and the right way round."""
    centre = _centres(cube)
    return {k for k, m in _pieces(cube).items() if all(n == centre[c] for c, (_, n) in m.items())}


class Colour:
    """What has to be in place for a solve that starts with the cross of one colour."""

    def __init__(self, colour: str):
        self.colour, self.top = colour, OPPOSITE[colour]
        held = Cube.solved().apply(TO_BOTTOM[FACE[_centres(Cube.solved())[colour]]])
        centre = _centres(held)
        side = {FACE[n]: c for c, n in centre.items()}
        ring = [side[f] for f in SIDES]
        self.cross = [frozenset({colour, s}) for s in ring]
        self.slots = {frozenset({ring[i], ring[(i + 1) % 4]}): (frozenset({colour, ring[i], ring[(i + 1) % 4]}),
                                                               frozenset({ring[i], ring[(i + 1) % 4]})) for i in range(4)}

    def crossed(self, home: set) -> bool:
        return all(e in home for e in self.cross)

    def done(self, home: set) -> frozenset:
        return frozenset(s for s, (c, e) in self.slots.items() if c in home and e in home)

    def f2l(self, home: set) -> bool:
        return self.crossed(home) and len(self.done(home)) == 4


COLOURS = [Colour(c) for c in "WYGBRO"]


def pair_name(slot: frozenset) -> str:
    """As the Cross page words it: the front or back colour first."""
    a, b = sorted(slot, key="GBROWY".index)
    return f"{COLOUR[a]}-{COLOUR[b]}"


def _oriented(cube: Cube, col: Colour, edges_only: bool = False) -> bool:
    """Every last layer piece shows the last layer colour up. Only meant when the F2L is in place."""
    up = _centres(cube)[col.top]
    return all(m[col.top][1] == up for k, m in _pieces(cube).items() if col.top in k and (len(k) == 2 or not edges_only))


def _last_turns(cube: Cube, col: Colour) -> list[str]:
    face = FACE[_centres(cube)[col.top]]
    return ["", face, face + "2", face + "'"]


def _solved_up_to_turn(cube: Cube, col: Colour, corners_only: bool = False) -> bool:
    for t in _last_turns(cube, col):
        home = _home(cube.apply([t]) if t else cube)
        if all(k in home for k in _pieces(cube) if col.top in k and (len(k) == 3 or not corners_only)):
            return True
    return False


def _top_up(cube: Cube, col: Colour) -> Cube:
    """The same cube with the last layer colour called yellow, so that the case tools of the app can read it."""
    swap = {col.top: "Y", "Y": col.top}
    return Cube([(p, n, swap.get(c, c)) for p, n, c in cube.stickers])


def oll_of(cube: Cube, col: Colour, cases: dict):
    mask = canonical_mask(_top_up(cube, col).u_layer_mask())
    return next((c for c in cases["oll"] if c["canonical_mask"] == mask), None)


def pll_of(cube: Cube, col: Colour, cases: dict):
    mark = pll_fingerprint(_top_up(cube, col))
    return next((c for c in cases["pll"] if c["fingerprint"] == mark), None)


# ---------------- the two ways beside a step ----------------
def shortest_cross(cube: Cube, col: Colour, limit: int = 3) -> dict:
    """The shortest crosses for this colour from the app's own table, for the cube held with that colour at the bottom."""
    held = cube.apply(TO_BOTTOM[FACE[_centres(cube)[col.colour]]])
    side = {FACE[n]: c for c, n in _centres(held).items()}
    pieces = _pieces(held)
    state = tuple(cross._IDX[pieces[frozenset({col.colour, side[f]})][col.colour]] for f in SIDES)
    table, found = cross._table(), []

    def walk(state, path):
        d = table[cross._index(state)]
        if d == 0:
            found.append(" ".join(path))
            return
        for m in cross.MOVES:
            if len(found) >= limit:
                return
            if path and path[-1][0] == m[0]:
                continue
            nxt = cross._step(state, m)
            if table[cross._index(nxt)] == d - 1:
                walk(nxt, path + [m])

    walk(state, [])
    return {"turns": table[cross._index(state)], "algs": found,
            "hold": f"{COLOUR[col.colour]} at the bottom, {COLOUR[side['F']]} in front".capitalize()}


@lru_cache(maxsize=1)
def _finder() -> dict:
    return json.loads((bundle_root() / "data" / "f2l_finder.json").read_text("utf-8"))["slots"]["FR"]


def pair_way(cube: Cube, col: Colour, slot: frozenset) -> dict | None:
    """The F2L finder's first answer for the position this pair is in, with its slot turned to the front right."""
    held = cube.apply(TO_BOTTOM[FACE[_centres(cube)[col.colour]]])
    for turn in ("", "y", "y2", "y'"):
        now = held.apply([turn]) if turn else held
        side = {FACE[n]: c for c, n in _centres(now).items()}
        if {side["F"], side["R"]} == slot:
            break
    corner, edge = col.slots[slot]
    pieces = _pieces(now)
    name = lambda loc: f"{_place(loc[0])}-{FACE[loc[1]]}"
    entry = _finder().get(f"{name(pieces[corner][col.colour])}.{name(pieces[edge][side['F']])}")
    if not entry:
        return None
    alg = entry["solutions"][0]["alg"]
    return {"alg": alg, "turns": turns(parse_moves(alg)), "case": entry.get("case"),
            "hold": f"{COLOUR[side['F']]} in front, {COLOUR[side['R']]} on the right"}


# ---------------- the split ----------------
def _milestones(states: list, homes: list, col: Colour) -> tuple | None:
    """(sum of the indexes where the cross, each further pair and the whole F2L were first there, the last of those).

    The colour that was solved gets there soonest. The F2L alone would not tell: after a skip of both last layer steps,
    another colour can look finished one turn earlier."""
    whole = next((i for i, h in enumerate(homes) if col.f2l(h)), None)
    if whole is None:
        return None
    total = 0
    for k in range(4):
        total += next(i for i, h in enumerate(homes) if col.crossed(h) and len(col.done(h)) >= k)
    return total + whole, whole


def _finished_at(homes: list, col: Colour, slot: frozenset, start: int, whole: int) -> int:
    """The move after which this pair is in for good. Looked at only while the cross is whole."""
    seen = [i for i in range(start, whole + 1) if col.crossed(homes[i])]
    since, last_in = None, None
    for i in seen:
        if slot in col.done(homes[i]):
            if since is None or last_in is not None and i - last_in > BRIEF_GAP and any(start <= j < i and j > last_in for j in seen):
                since = i
            last_in = i
    return since


def _case_step(kind: str, name: str, stage: str | None = None, case: dict | None = None) -> dict:
    step = {"kind": kind, "name": name}
    if case is not None:
        step["case"] = [stage, str(case["id"])]
    return step


def _case_name(stage: str, case: dict | None) -> str:
    if case is None:
        return stage.upper()
    name = str(case["name"])
    return f"{stage.upper()} {case['id']}" + (f" ({name})" if stage == "oll" and name != str(case["id"]) else "")


def _listed(moves: list[str], algs: list[str]) -> bool:
    """Whether these moves are one of these algs, turns of the top and rotations around them aside."""
    def core(t):
        t = list(t)
        while t and t[0][0] in "Uy":
            t.pop(0)
        while t and t[-1][0] in "Uy":
            t.pop()
        return t
    return any(core(moves) == core(parse_moves(a)) for a in algs)


def left_over(cube: Cube) -> str:
    """What a solution that does not solve the cube leaves undone."""
    for m in [f + s for f in "UDRLFB" for s in ("", "'", "2")]:
        if cube.apply([m]).is_solved():
            return f"Only one turn is missing at the end: {m} as you hold the cube there."
    home = _home(cube)
    col = max(COLOURS, key=lambda c: (c.f2l(home), c.crossed(home), len(c.done(home)) if c.crossed(home) else 0, sum(e in home for e in c.cross)))
    name = COLOUR[col.colour]
    if col.f2l(home):
        if _oriented(cube, col):
            return f"The F2L and the OLL are done (cross on {name}), the PLL is not."
        return f"The F2L is done (cross on {name}), the last layer is not."
    if col.crossed(home):
        n = len(col.done(home))
        return f"The {name} cross and {n} of the 4 pairs are done, the rest is not." if n else f"The {name} cross is done, no pair is."
    wrong = [k for k in _pieces(cube) if k not in home]
    words = ["-".join(COLOUR[c] for c in sorted(k, key="WYGBRO".index)) + (" edge" if len(k) == 2 else " corner") for k in wrong]
    words.sort()
    more = f" and {len(words) - 6} more" if len(words) > 6 else ""
    return f"{len(words)} pieces are not in their place: {', '.join(words[:6])}{more}."


def split(scramble: str, solution: str, cases: dict, chosen=None) -> dict:
    """``cases``: the OLL and PLL lists of the app's data. ``chosen(stage, id)``: the alg you use for that case."""
    start, moves = read(scramble, "scramble"), read(solution, "solution")
    if not start:
        raise BadInput("Type the scramble first.")
    if not moves:
        raise BadInput("Type the moves of your solve.")
    states = [Cube.solved().apply(["z2", *start])]        # scrambles are made with white up, the simulator has yellow up
    if states[0].is_solved():
        raise BadInput("This scramble leaves the cube solved.")
    for m in moves:
        states.append(states[-1].apply([m]))
    base = {"scramble": " ".join(start), "moves": moves, "turns": turns(moves), "rotations": rotations(moves)}
    if not states[-1].is_solved():
        return {**base, "solved": False, "left": left_over(states[-1])}
    homes = [_home(s) for s in states]

    ranked = sorted((m, i) for i, col in enumerate(COLOURS) if (m := _milestones(states, homes, col)))
    (_, whole), col = ranked[0][0], COLOURS[ranked[0][1]]
    cross_end = next(i for i, h in enumerate(homes) if col.crossed(h))
    if turns(moves[:cross_end]) > max(16, .3 * base["turns"]):
        steps = _roux(states, moves)
        return {**base, "solved": True, "cfop": False, **({"roux": True, "steps": steps, "remarks": []} if steps else {})}

    steps: list[dict] = []

    def closed(i: int) -> int:
        """Past a closing rotation: an alg that tilts the cube is not over until the cross is at the bottom again."""
        j = i
        while _centres(states[j])[col.colour] != (0, -1, 0) and j < len(moves) and moves[j][0] in "xyz":
            j += 1
        return j if _centres(states[j])[col.colour] == (0, -1, 0) else i

    def add(step: dict, a: int, b: int) -> dict:
        a, b = closed(a) if a else 0, closed(b)
        part = moves[a:b]
        step.update({"from": a, "to": b, "moves": part, "turns": turns(part), "rotations": rotations(part)})
        steps.append(step)
        return step

    ends = {s: _finished_at(homes, col, s, cross_end, whole) for s in col.slots}
    # the last pair is in when the F2L is: it takes the moves up to there
    final = max(ends.values())
    ends = {s: whole if e == final else e for s, e in ends.items()}
    free = [s for s in col.slots if ends[s] == cross_end]
    title = ("XXXXCross" if len(free) == 4 else "X" * len(free) + "Cross") if free else "Cross"
    step = add(_case_step("cross", title + (f" with the {' and '.join(pair_name(s) for s in free)} pair{'s' if len(free) > 1 else ''}" if free else "")), 0, cross_end)
    opening = 0
    while opening < cross_end and moves[opening][0] in "xyz":
        opening += 1
    step["beside"] = shortest_cross(states[opening], col)

    at, count = cross_end, len(free)
    for end in sorted({e for e in ends.values() if e > cross_end}):
        got = [s for s in col.slots if ends[s] == end]
        numbers = " and ".join(str(count + i + 1) for i in range(len(got)))
        names = " and ".join(pair_name(s) for s in got)
        step = add(_case_step("pair", f"Pair{'s' if len(got) > 1 else ''} {numbers}: {names}"), at, end)
        if len(got) == 1:
            way = pair_way(states[at], col, got[0])
            if way:
                step["beside"] = way
                if way["case"]:
                    step["case"] = ["f2l", way["case"]]
        else:
            step["together"] = True
        at, count = end, count + len(got)

    # the last layer
    n = len(moves)
    top_done = next(i for i in range(whole, n + 1) if col.f2l(homes[i]) and _oriented(states[i], col))
    permuted = next(i for i in range(top_done, n + 1)
                    if col.f2l(homes[i]) and _oriented(states[i], col) and _solved_up_to_turn(states[i], col))

    def aufs(a: int, b: int) -> int:
        """Turns of the top at the start of a step: the angle, not the alg."""
        k = 0
        for i in range(a, b):
            if moves[i][0] in "xyz":
                continue
            if not col.f2l(homes[i + 1]):
                break
            k += 1
        return k

    def known(stage: str, case: dict | None) -> list[str]:
        if case is None:
            return []
        return [a["alg"] for a in case["algs"]] + ([chosen(stage, str(case["id"]))] if chosen else [])

    def mine(step: dict, stage: str, case: dict | None) -> None:
        if case is None or chosen is None:
            return
        alg = chosen(stage, str(case["id"]))
        step["beside"] = {"alg": alg, "turns": turns(parse_moves(alg)), "name": _case_name(stage, case)}
        step["compare"] = step["turns"] - aufs(step["from"], step["to"])

    if top_done == whole:
        add({**_case_step("oll", "OLL skip"), "skip": True}, whole, whole)
    else:
        full = oll_of(states[whole], col, cases)
        half = None
        if not _listed(moves[whole:top_done], known("oll", full)) and not _oriented(states[whole], col, edges_only=True):
            half = next((i for i in range(whole + 1, top_done) if col.f2l(homes[i]) and _oriented(states[i], col, edges_only=True)), None)
        if half is None:
            step = add(_case_step("oll", _case_name("oll", full), "oll", full), whole, top_done)
            mine(step, "oll", full)
        else:
            add(_case_step("oll", "2-look OLL, first look: the cross on top"), whole, half)
            second = oll_of(states[half], col, cases)
            step = add(_case_step("oll", f"2-look OLL, second look: {_case_name('oll', second)}", "oll", second), half, top_done)
            mine(step, "oll", second)
            step["whole"] = {"case": ["oll", str(full["id"])], "name": _case_name("oll", full), "turns": turns(moves[whole:top_done])} if full else None

    if permuted == top_done:
        add({**_case_step("pll", "PLL skip"), "skip": True}, top_done, top_done)
    else:
        full = pll_of(states[top_done], col, cases)
        half = None
        if not _listed(moves[top_done:permuted], known("pll", full)) and not _solved_up_to_turn(states[top_done], col, corners_only=True):
            half = next((i for i in range(top_done + 1, permuted) if col.f2l(homes[i]) and _oriented(states[i], col)
                         and _solved_up_to_turn(states[i], col, corners_only=True)), None)
        if half is None:
            step = add(_case_step("pll", _case_name("pll", full), "pll", full), top_done, permuted)
            mine(step, "pll", full)
        else:
            add(_case_step("pll", "2-look PLL, first look: the corners"), top_done, half)
            second = pll_of(states[half], col, cases)
            step = add(_case_step("pll", f"2-look PLL, second look: {_case_name('pll', second)}", "pll", second), half, permuted)
            mine(step, "pll", second)
            step["whole"] = {"case": ["pll", str(full["id"])], "name": _case_name("pll", full), "turns": turns(moves[top_done:permuted])} if full else None
    if closed(permuted) < n:
        add(_case_step("last", "Last turn" if turns(moves[permuted:]) else "Rotation at the end"), permuted, n)
    return {**base, "solved": True, "cfop": True, "colour": COLOUR[col.colour], "steps": steps, "remarks": remarks(steps, chosen)}


# ---------------- Roux ----------------
_REF = _centres(Cube.solved())
_LEAST_FIRST = 24                               # a first block may take this many turns, or a third of the solve


def _times(a: tuple, b: tuple) -> tuple:
    return a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]


class Block:
    """The block of three by two on the side ``side``, with the colour ``low`` at the bottom. Slices move the centres
    during a Roux solve, so the block itself says which way the cube is held."""

    def __init__(self, low: str, side: str):
        self.low, self.side = low, side
        self.key = frozenset({low, side})
        ends = [c for c in "WYGBRO" if c not in (low, side, OPPOSITE[low], OPPOSITE[side])]
        self.pieces = [self.key, *(frozenset({side, c}) for c in ends), *(frozenset({low, side, c}) for c in ends)]
        self.corners = [frozenset({OPPOSITE[low], s, c}) for s in (side, OPPOSITE[side]) for c in ends]

    def frame(self, pieces: dict) -> dict:
        """Where each colour would face if the whole cube were solved around this block."""
        at = pieces[self.key]
        a, b = at[self.low][1], at[self.side][1]
        third = next(c for c, n in _REF.items() if n == _times(_REF[self.low], _REF[self.side]))
        out = {self.low: a, self.side: b, third: _times(a, b)}
        return {**out, **{OPPOSITE[c]: tuple(-x for x in n) for c, n in out.items()}}

    def there(self, pieces: dict, centre: dict) -> dict | None:
        frame = self.frame(pieces)
        ok = centre[self.side] == frame[self.side] and all(n == frame[c] for k in self.pieces for c, (_, n) in pieces[k].items())
        return frame if ok else None


def _roux(states: list, moves: list[str]) -> list[dict] | None:
    """First block, second block, corners, last six edges, or None when the solve does not go that way."""
    seen = [(_pieces(s), _centres(s)) for s in states]
    blocks = {(low, side): Block(low, side) for low in OPPOSITE for side in OPPOSITE if side not in (low, OPPOSITE[low])}
    first = {k: next((i for i, s in enumerate(seen) if b.there(*s)), len(seen)) for k, b in blocks.items()}

    def second(low: str, side: str) -> int:
        a, b = blocks[low, side], blocks[low, OPPOSITE[side]]
        return next((i for i in range(first[low, side], len(seen)) if (f := a.there(*seen[i])) and b.there(*seen[i]) == f), len(seen))

    both, one, key = min((second(*k), first[k], k) for k in blocks)
    if both >= len(moves) or turns(moves[:one]) > max(_LEAST_FIRST, turns(moves) / 3):
        return None
    block, other = blocks[key], blocks[key[0], OPPOSITE[key[1]]]

    def cornered(i: int) -> bool:
        pieces, centre = seen[i]
        frame = block.there(pieces, centre)
        if not frame or other.there(pieces, centre) != frame:
            return False
        top = OPPOSITE[block.low]
        for _ in range(4):
            if all(n == frame[c] for k in block.corners for c, (_, n) in pieces[k].items()):
                return True
            frame = {c: n if c in (top, block.low) else _times(frame[top], n) for c, n in frame.items()}
        return False

    corners = next(i for i in range(both, len(seen)) if cornered(i))
    names = [f"First block: {COLOUR[key[1]]} with {COLOUR[key[0]]}", f"Second block: {COLOUR[OPPOSITE[key[1]]]} with {COLOUR[key[0]]}", "Corners", "Last six edges"]
    steps, at = [], 0
    for kind, name, end in zip(("fb", "sb", "corners", "edges"), names, (one, both, corners, len(moves))):
        part = moves[at:end]
        steps.append({"kind": kind, "name": name if part else f"{name.split(':')[0]} skip", "from": at, "to": end, "moves": part,
                      "turns": turns(part), "rotations": rotations(part), **({} if part else {"skip": True})})
        at = end
    return steps


def remarks(steps: list[dict], chosen=None) -> list[dict]:
    """One sentence for each step that took clearly more turns than the way beside it."""
    out = []
    for i, s in enumerate(steps):
        way = s.get("beside")
        if way and s["kind"] == "cross" and s["turns"] >= way["turns"] + CLEARLY["cross"] and not s["name"].startswith("X"):
            out.append({"step": i, "go": "cross", "text": f"The cross took {s['turns']} turns. The shortest cross of this colour takes {way['turns']}."})
        elif way and s["kind"] == "pair" and s["turns"] >= way["turns"] + CLEARLY["pair"]:
            out.append({"step": i, "go": "case" if "case" in s else "finder",
                        "text": f"{s['name']} took {s['turns']} turns. The listed way for this position takes {way['turns']}."})
        elif way and s["kind"] in ("oll", "pll") and s["compare"] >= way["turns"] + CLEARLY["last"]:
            out.append({"step": i, "go": "case", "text": f"{way['name']} took {s['compare']} turns after the turn of the top. Your alg takes {way['turns']}."})
        whole = s.get("whole")
        if whole and chosen:
            one = turns(parse_moves(chosen(*whole["case"])))
            if whole["turns"] >= one + CLEARLY["last"]:
                out.append({"step": i, "go": "case", "case": whole["case"],
                            "text": f"Two looks took {whole['turns']} turns. {whole['name']} in one alg takes {one}."})
    return out
