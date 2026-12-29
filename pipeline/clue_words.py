"""The words of the recognition clues of the 3x3 sets.

A clue names only stickers a person sees from the top, the front and the right, and says what is there. It is made of the
fewest facts that no other case of its group shows. Of clues with as few facts, the one a solver reads soonest wins:
headlights and bars in front, then on the right, then the top; two stickers alike before one on its own; the same colour
before the opposite one before a neighbouring one. No clue has more than MOST words.

A case is read off the simulator: ``look(moves)`` is {(position, normal): colour} of the cube its setup leaves."""
from __future__ import annotations

import json
import re
import sys
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path

from .cube import Cube

MOST = 30
TURNS = ("", "U", "U2", "U'")
OPPOSITE = [{"G", "B"}, {"O", "R"}, {"Y", "W"}]

_F, _R, _U = (0, 0, 1), (1, 0, 0), (0, 1, 0)
# every sticker a clue may name: (position, normal)
SPOT = {"Fl": ((-1, 1, 1), _F), "Fm": ((0, 1, 1), _F), "Fr": ((1, 1, 1), _F),
        "Rn": ((1, 1, 1), _R), "Rm": ((1, 1, 0), _R), "Rf": ((1, 1, -1), _R),
        "Ufl": ((-1, 1, 1), _U), "Ufr": ((1, 1, 1), _U), "Ubl": ((-1, 1, -1), _U), "Ubr": ((1, 1, -1), _U),
        "Uf": ((0, 1, 1), _U), "Ur": ((1, 1, 0), _U), "Ub": ((0, 1, -1), _U), "Ul": ((-1, 1, 0), _U),
        # the corner and the edge down in the front right slot
        "SF": ((1, -1, 1), _F), "SR": ((1, -1, 1), _R), "EF": ((1, 0, 1), _F), "ER": ((1, 0, 1), _R)}
CORNER_SPOTS = ("Fl", "Fr", "Rn", "Rf", "Ufl", "Ufr", "Ubl", "Ubr")
EDGE_SPOTS = ("Fm", "Rm")

NAME = {"Fl": "the left sticker in front", "Fm": "the edge in front", "Fr": "the right sticker in front",
        "Rn": "the near sticker on the right", "Rm": "the edge on the right", "Rf": "the far sticker on the right",
        "Ufl": "the front left top sticker", "Ufr": "the front right top sticker",
        "Ubl": "the back left top sticker", "Ubr": "the back right top sticker"}


def look(moves: str) -> dict:
    """{(position, normal): colour} of a solved cube after ``moves``, with the green centre back in front."""
    return {(p, n): c for p, n, c in Cube.solved().apply(moves).held().stickers}


def at(cube: dict, spot: str) -> str:
    return cube[SPOT[spot]]


def relation(x: str, y: str) -> str:
    return "same" if x == y else "opposite" if {x, y} in OPPOSITE else "next"


@dataclass(frozen=True)
class Fact:
    cost: float
    side: int               # where it is read: 0 front, 1 right, 2 top; sentences go in this order
    text: str
    test: object            # cube -> bool


def words(text: str) -> int:
    return len(text.split())


def sentence(text: str) -> str:
    return text[0].upper() + text[1:] + "."


_PLACES = [(p, n) for p, n, _ in Cube.solved().stickers]


def of_state(state: bytes) -> dict:
    """The same for a state of 54 letters, as the builders of the 3x3 sets keep them."""
    return dict(zip(_PLACES, map(chr, state)))


def yellow_spots(cube: dict) -> frozenset:
    """Where yellow shows on the corners, hidden sides included."""
    return frozenset(at for at, c in cube.items() if c == "Y" and all(at[0]))


# ---------------- choosing ----------------
def fewest(facts: list[Fact], others: list, render=None, most: int = MOST, limit: int = 7) -> list[Fact] | None:
    """The fewest facts that none of ``others`` shows all of, the cheapest of those; None when there are none."""
    render = render or say
    facts = sorted(facts, key=lambda f: (f.cost, f.side, f.text))
    masks = [sum(1 << i for i, o in enumerate(others) if f.test(o)) for f in facts]
    everyone = (1 << len(others)) - 1
    if not others:
        return facts[:1]
    for n in range(1, limit + 1):
        best: list = [float("inf"), None]

        def walk(start: int, left: int, chosen: list, cost: float) -> None:
            need = n - len(chosen)
            for i in range(start, len(facts) - need + 1):
                f = facts[i]
                if cost + f.cost * need >= best[0]:
                    return
                now = left & masks[i]
                if now == left:
                    continue
                if need == 1:
                    if not now and words(render(chosen + [f])) <= most:
                        best[0], best[1] = cost + f.cost, chosen + [f]
                        return
                else:
                    walk(i + 1, now, chosen + [f], cost + f.cost)

        walk(0, everyone, [], 0.0)
        if best[1]:
            return best[1]
    return None


def say(facts: list[Fact]) -> str:
    """The sentences, the front first. The same thing seen in front and on the right is said once."""
    texts = [f.text for f in sorted(facts, key=lambda f: (f.side, f.cost, f.text))]
    for alike in ("opposite colours", "neighbouring colours"):
        both = [sentence(f"{head}, the two corners are {alike}") for head in ("in front", "on the right")]
        if all(t in texts for t in both):
            texts[texts.index(both[0])] = sentence(f"in front and on the right, the two corners are {alike}")
            texts.remove(both[1])
    for thing in ("Headlights", "A bar"):
        both = [f"{thing} in front.", f"{thing} on the right."]
        if all(t in texts for t in both):
            texts[texts.index(both[0])] = f"{thing} in front and on the right."
            texts.remove(both[1])
    return " ".join(_paired(texts))


def _paired(texts: list[str]) -> list[str]:
    """Two pairs that stand in the same relation are said in one breath, which is shorter and easier to hold on to."""
    for head, pattern in (("Matching colours", r"(.+) matches (.+)\."), ("Opposite colours", r"(.+) is the opposite of (.+)\."),
                          ("Neighbouring colours", r"(.+) and (.+) are neighbouring colours\.")):
        found = [(t, m) for t in texts if (m := re.fullmatch(pattern, t)) and not t.startswith(("In front", "On the right"))]
        if len(found) < 2:
            continue
        partners: dict = {}
        for _, m in found:
            partners.setdefault(m[1][0].lower() + m[1][1:], []).append(m[2])
        pairs = [f"{one} with {' and '.join(more)}".replace(" top sticker", " top") for one, more in partners.items()]
        said = pairs[0] if len(pairs) == 1 else f"{', '.join(pairs[:-1])}, and {pairs[-1]}"
        texts[texts.index(found[0][0])] = f"{head}: {said}."
        for t, _ in found[1:]:
            texts.remove(t)
    return texts


# ---------------- facts about colours ----------------
def _side_facts(cube: dict, edges: bool, yellow: str) -> list[Fact]:
    """Headlights, bars, blocks and corner pairs of the front and the right side."""
    out = []
    for side, head, left, mid, right, ends in ((0, "in front", "Fl", "Fm", "Fr", ("on the left", "on the right")),
                                               (1, "on the right", "Rn", "Rm", "Rf", ("at the near end", "at the far end"))):
        a, m, b = at(cube, left), at(cube, mid), at(cube, right)
        if yellow not in (a, b):
            kind = relation(a, b)
            if kind == "same":
                out.append(Fact(1.2 + side, side, sentence(f"headlights {head}"),
                                lambda c, x=left, y=right: at(c, x) == at(c, y)))
            else:
                text = f"{head}, the two corners are {'opposite' if kind == 'opposite' else 'neighbouring'} colours"
                out.append(Fact((3.5 if kind == "opposite" else 5) + side / 2, side, sentence(text),
                                lambda c, x=left, y=right, k=kind, yy=yellow: yy not in (at(c, x), at(c, y)) and relation(at(c, x), at(c, y)) == k))
        if not edges or m == yellow:
            continue
        if a == m == b:
            out.append(Fact(1.0 + side, side, sentence(f"a bar {head}"),
                            lambda c, x=left, y=mid, z=right: at(c, x) == at(c, y) == at(c, z)))
        for corner, end in ((left, ends[0]), (right, ends[1])):
            if at(cube, corner) == m:
                text = f"a block in front, {end}" if side == 0 else f"a block on the right, {end}"
                out.append(Fact(2.5 + side / 2, side, sentence(text), lambda c, x=corner, y=mid: at(c, x) == at(c, y)))
    return out


def _pair_facts(cube: dict, spots: tuple, yellow: str) -> list[Fact]:
    """What two stickers, wherever they are, have to do with each other."""
    out = []
    weight = {"F": 0.0, "R": 0.6, "U": 1.6}
    for a, b in combinations(spots, 2):
        x, y = at(cube, a), at(cube, b)
        if yellow in (x, y) or SPOT[a][0] == SPOT[b][0]:
            continue
        kind = relation(x, y)
        one_side = a[0] == b[0] != "U"
        if one_side and (kind == "same" or {a, b} <= set(CORNER_SPOTS)):
            continue                                        # said as headlights, blocks or the two corners
        na, nb = NAME[a], NAME[b]
        if kind == "same":
            text = f"{na} matches {nb}"
        elif kind == "opposite":
            text = f"{na} is the opposite of {nb}"
        else:
            text = f"{na} and {nb} are neighbouring colours"
        cost = 6 + weight[a[0]] + weight[b[0]] + {"same": 0, "opposite": 2, "next": 4}[kind]
        out.append(Fact(cost, {"F": 0, "R": 1, "U": 2}[a[0]], sentence(text),
                        lambda c, p=a, q=b, k=kind, yy=yellow: yy not in (at(c, p), at(c, q)) and relation(at(c, p), at(c, q)) == k))
    return out


def _one_side(cube: dict, yellow: str) -> list[Fact]:
    """For a case that looks much the same from every side: neighbouring colours on just one of the two sides."""
    def odd(c: dict) -> bool:
        pairs = [(at(c, "Fl"), at(c, "Fr")), (at(c, "Rn"), at(c, "Rf"))]
        return all(yellow not in p for p in pairs) and sum(relation(*p) == "next" for p in pairs) == 1
    if not odd(cube):
        return []
    return [Fact(8, 0, "Only one of front and right has two neighbouring corner colours.", odd)]


def colour_facts(cube: dict, edges: bool = False, yellow: str = "Y") -> list[Fact]:
    spots = ("Fl", "Fm", "Fr", "Rn", "Rm", "Rf", "Ufl", "Ufr", "Ubl", "Ubr") if edges else CORNER_SPOTS
    return _side_facts(cube, edges, yellow) + _one_side(cube, yellow) + _pair_facts(cube, spots, yellow)


def colour_clue(ways: list[dict], shown: dict, others: list[dict], edges: bool = False, head: str = "",
                spare: int = 6) -> tuple[str, bool]:
    """(clue, holds always): ``ways`` are the cubes this case can be with its yellow stickers where they are, ``shown`` the
    one in the picture. When nothing true of every way tells it apart, the facts are those of the picture."""
    render = lambda chosen: f"{head} {say(chosen)}".strip()
    mine = colour_facts(shown, edges)
    every = [f for f in mine if all(f.test(w) for w in ways)]
    got = fewest(every, others, render)
    if got:
        return render(got), True
    got = fewest(mine, others, render, MOST - spare)      # leaves room to say "turn the top"
    if not got:
        raise ValueError(f"no clue tells this case apart: {head}")
    return render(got), False


# ---------------- facts about where yellow shows ----------------
YELLOW_AT = {"Fl": "yellow in front, at the left end", "Fr": "yellow in front, at the right end",
             "Rn": "yellow on the right side, at the near end", "Rf": "yellow on the right side, at the far end"}
PLACE = {"Ufl": "front left", "Ufr": "front right", "Ubl": "back left", "Ubr": "back right"}


def listing(items: list[str]) -> str:
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} and {items[-1]}"


# ---------------- writing them into a data file ----------------
def dump(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def rewrite(path: Path, write, keys: tuple = ("clue", "hold", "tell", "angles")) -> None:
    """Writes the clues of a data file again: ``write(cases)`` changes them in place. Nothing else may change."""
    text = path.read_text("utf-8")
    data = json.loads(text)
    if dump(data) != text.rstrip("\n"):
        raise ValueError(f"{path.name} is not written the way the builders write it")
    kept = lambda d: dump({**d, "cases": [{k: v for k, v in c.items() if k not in keys} for c in d["cases"]]})
    before = kept(data)
    write(data["cases"])
    if kept(data) != before:
        raise ValueError(f"writing the clues of {path.name} changed more than clues")
    path.write_bytes((dump(data) + text[len(text.rstrip(chr(10))):]).encode("utf-8"))
    print(path.name, len(data["cases"]), "cases, clues written", file=sys.stderr)
