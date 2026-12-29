"""Builds data/two_packs.json: every case of TCLL+ and TCLL- for the 2x2, with algs, clues and how often each comes up.

The first layer is built, but one of its corners is twisted in place. The corner is held at the bottom, front right.
TCLL+: it is twisted clockwise (looking at the corner), so its white sticker faces the front.
TCLL-: it is twisted anticlockwise, so its white sticker faces the right.
One alg turns that corner and does the whole top.

Nothing here comes from another site: the cases are counted out, and the algs are found by our own search of every
way to solve them with R, U and F. Run: python -m pipeline.two_packs"""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from itertools import combinations, permutations, product
from pathlib import Path

from . import clue_words, handcost, two, two_cases as tc
from .f2l_finder import cost as turn_cost

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "two_packs.json"
SPIN, WHOLE = tc.SPIN, tc.WHOLE
# set id -> name, how the twisted corner is turned (1: white to the front, 2: white to the right), where its white shows
SETS = {"tcllp": ("TCLL+", 1, "front"), "tcllm": ("TCLL-", 2, "right side")}
KEEP = 4
TOP = (1, 2, 3, 0)                      # two.CORNERS of the top, clockwise from above: front left, back left, back right, front right
SPOT = ("front left", "back left", "back right", "front right")
# which side the yellow of a top corner faces when it is not on top
FACING = (("on top", "in front", "on the left"), ("on top", "on the left", "at the back"),
          ("on top", "at the back", "on the right"), ("on top", "on the right", "in front"))


# ---------------- the cases ----------------
def faces_of(perm: tuple, twist: tuple, k: int) -> dict:
    """The six sides for this top (which piece is where and how it is turned, clockwise) over a twisted bottom corner."""
    piece, turn = [0, 1, 2, 3, 4, 5, 6, 7], [0] * 8
    for spot, p, t in zip(TOP, perm, twist):
        piece[spot], turn[spot] = TOP[p], t
    turn[4] = k                                                             # DFR
    at = {c: [two.COLOUR[two.CORNERS[piece[i]][(j - turn[i]) % 3]] for j in range(3)] for i, c in enumerate(two.CORNERS)}
    return {f: "".join(at[c][c.index(f)] for c in rows) for f, rows in two._ROWS.items()}


def key_of(perm: tuple, twist: tuple) -> tuple:
    """The same for every turn of the top before the alg and after it."""
    spots = list(zip(twist, perm))
    return min(tuple((t, (p + j) % 4) for t, p in spots[i:] + spots[:i]) for i in range(4) for j in range(4))


def tops(k: int) -> dict:
    """Every case over a bottom corner twisted by k: key -> how many of the 648 ways the top can lie."""
    out: dict = {}
    for perm in permutations(range(4)):
        for t in product(range(3), repeat=3):
            twist = (*t, (-k - sum(t)) % 3)
            key = key_of(perm, twist)
            out[key] = out.get(key, 0) + 1
    return out


def _turned(t: tuple) -> list[tuple]:
    return [t[i:] + t[:i] for i in range(4)]


def shape_of(twist: tuple) -> tuple[str, str, tuple]:
    """The group of these top twists: id, name, and the side it is always shown from."""
    up = twist.count(0)
    all4 = _turned(twist)
    # of the ways to hold it, take the one that shows the most yellow in front
    show = lambda rows: min(rows, key=lambda t: (-((t[0] == 1) + (t[3] == 2)), t))
    if up == 3:
        return "3up", "Three up", show(all4)
    if up == 2:
        adjacent = any(t[0] == t[1] == 0 for t in all4)
        return ("side", "Two up, side by side", show(all4)) if adjacent else ("diag", "Two up, diagonal", show(all4))
    if up == 1:
        held = next(t for t in all4 if t[0] == 0)
        odd = next(i for i in (1, 2, 3) if held.count(held[i]) == 1)         # the one turned differently from the other two
        sid = ("bl", "br", "fr")[odd - 1]
        return f"one-{sid}", f"One up, odd one {SPOT[odd]}", held
    if len(set(twist)) == 1:
        return "pin", "Pinwheel", twist
    return "three", "Three alike", show(all4)


def hold_text(twist: tuple, where: str) -> str:
    """Only the yellow stickers you see: on top, in front and on the right."""
    said = []
    for face in ("in front", "on the right", "on top"):
        spots = [f"the {SPOT[i]}" for i, t in enumerate(twist) if FACING[i][t] == face]
        if spots:
            said.append(f"{face} at {' and '.join(spots) if len(spots) < 3 else ', '.join(spots[:-1]) + ' and ' + spots[-1]}")
    return (f"Keep the twisted corner at the bottom, front right, with its white on the {where}. "
            f"Turn the top until yellow shows {', '.join(said)}.")


def write_clues(cases: list[dict]) -> None:
    """The holds, clues and other angles again, from the nets."""
    for c in cases:
        others = [o for o in cases if (o["set"], o["shape"]) == (c["set"], c["shape"]) and o is not c]
        c["clue"] = clue(c["net"], [n for o in others for n in twins(c["net"], o["net"])])
        c["angles"] = angles(c, others)
        c["hold"] = hold_text(twists_of(c["net"]), SETS[c["set"]][2])


# ---------------- the clue ----------------
ORDER = {"F": 0, "R": 1, "U": 2}
PLACE = tc.PLACE


def twists_of(net: dict) -> tuple:
    return tuple([net[f][two._ROWS[f].index(c)] for f in c].index("Y") for c in two._AROUND)


def relations(net: dict) -> dict:
    out = {}
    for a, b in combinations(range(8), 2):
        x, y = (net[tc.SEEN[i][0]][tc.SEEN[i][1]] for i in (a, b))
        if "Y" not in (x, y):
            out[a, b] = "same" if x == y else "opposite" if two.OPPOSITE[x] == y else "next"
    return out


def _sides(rel) -> list[int]:
    """The two stickers, the one in front first."""
    return sorted(rel[0], key=lambda i: (ORDER[tc.SEEN[i][0]], i))


def _cost(rel) -> tuple:
    a, b = _sides(rel)
    fa, fb = tc.SEEN[a][0], tc.SEEN[b][0]
    return ORDER[fa] + ORDER[fb] + (fa != fb), rel[1] == "next", rel[1] == "opposite", a, b


def say(rel) -> str:
    a, b = _sides(rel)
    (fa, _, na), (fb, _, nb), kind = tc.SEEN[a], tc.SEEN[b], rel[1]
    if fa == fb != "U":
        word = {"same": "equal", "opposite": "opposite", "next": "neighbouring"}[kind]
        return f"{'In front' if fa == 'F' else 'On the right'}, two {word} colours."
    first = f"On top, the {na} sticker" if fa == fb else f"The {na} top sticker" if fa == "U" else f"The {na} sticker {PLACE[fa]}"
    second = f"the {nb} one" if fa == fb else f"the {nb} top one" if fb == "U" else f"the {nb} one {PLACE[fb]}"
    return {"same": f"{first} matches {second}.", "opposite": f"{first} is the opposite of {second}.",
            "next": f"{first} is a neighbouring colour of {second}."}[kind]


def clue(net: dict, others: list[dict]) -> str:
    """The least you have to see to know this case. Equal and opposite colours first, neighbouring ones only if needed."""
    rest = [set(relations(n).items()) for n in others]
    for near in (False, True):
        mine = sorted((r for r in relations(net).items() if near or r[1] != "next"), key=_cost)
        for n in (1, 2, 3, 4):
            found = [s for s in combinations(mine, n) if not any(set(s) <= r for r in rest)]
            if found:
                best = min(found, key=lambda s: (sum(_cost(r)[1] for r in s), sum(_cost(r)[0] for r in s), sum(_cost(r)[2] for r in s)))
                return " ".join(say(r) for r in sorted(best, key=_cost))
    raise ValueError("no clue tells this case apart")


def twins(net: dict, other: dict, y: str = "") -> list[dict]:
    """Every way the other case can lie with the same yellow pattern, both seen after the whole cube turn ``y``."""
    want = twists_of(net)
    seen = (two._faces(two.play(other, tc.join(u, y))) for u in SPIN)
    return [n for n in seen if twists_of(n) == want]


def angles(c: dict, others: list[dict]) -> list[dict]:
    out = []
    for y in WHOLE[1:]:
        net = two._faces(two.play(c["net"], y))
        out.append({"turn": y, "net": net, "clue": clue(net, [n for o in others for n in twins(net, o["net"], y)])})
    return out


# ---------------- the algs ----------------
def _starts(setup: str) -> list[dict]:
    """The case as it can be met: any turn of the top before and after, and from any side."""
    return [two.net(tc.join(before, setup, u, y)) for before, u, y in product(SPIN, SPIN, WHOLE)]


def turning(alg: str) -> float:
    """Lower is nicer: the cost used for F2L algs, and a little more for every turn of the front."""
    return round(turn_cost(alg) + .5 * sum(m[0] == "F" for m in alg.split()), 2)


def search(setup: str, spare: int = 2) -> tuple[int, list[str]]:
    """The fewest moves for this case, and every alg up to ``spare`` moves longer, none beginning or ending on the top."""
    far = two._far()
    at = {two._at(n) for n in _starts(setup)}
    least = min(far[p * 729 + o] for p, o in at)
    found = set()
    for n in range(least, least + spare + 1):
        for start in at:
            found |= {" ".join(s) for s in two._ways(start, n, 10 ** 6) if s[0][0] != "U" and s[-1][0] != "U"}
        if n > least and len(found) >= 40:                                   # plenty to choose from
            break
    return least, sorted(found)


def algs_for(setup: str) -> list[dict]:
    least, found = search(setup)
    ranked = sorted(found, key=lambda a: (turning(a), a))
    # the two best of the shortest, then whatever turns best
    chosen = [a for a in ranked if len(a.split()) == least][:2]
    chosen += [a for a in ranked if a not in chosen][:KEEP - len(chosen)]
    out = []
    for alg in sorted(chosen, key=lambda a: (turning(a), a)):
        turn, last = tc.fits(setup, alg)
        n = len(alg.split())
        out.append({"alg": alg, "turn": turn, "last": last, "moves": n, "shortest": n == least, "from": "solver"})
    return out


# ---------------- all of it ----------------
def cases_of(sid: str) -> list[dict]:
    name, k, where = SETS[sid]
    counts, found, groups = tops(k), [], {}
    for key in counts:
        twist = tuple(t for t, _ in key)
        shape, group, held = shape_of(twist)
        i = next(i for i, t in enumerate(_turned(twist)) if t == held)
        perm = tuple(p for _, p in key[i:] + key[:i])
        # the colours go round with the top: take the turn that puts the lowest piece first
        perm = min(tuple((p + j) % 4 for p in perm) for j in range(4))
        groups.setdefault((shape, group, held), []).append((-counts[key], perm, key))
    order = ["3up", "side", "diag", "one-bl", "one-br", "one-fr", "pin", "three"]
    for (shape, group, held), mine in sorted(groups.items(), key=lambda g: order.index(g[0][0])):
        for number, (_, perm, key) in enumerate(sorted(mine), 1):
            setup = tc.written(faces_of(perm, held, k))
            net = two.net(setup)
            found.append({"id": f"{sid}-{shape}-{number}", "set": sid, "group": group, "shape": shape, "kind": "both",
                          "name": f"{group} {number}", "setup": setup, "net": net, "odds": counts[key],
                          "hold": hold_text(held, where), "algs": handcost.order(algs_for(setup))})
    for c in found:
        others = [o for o in found if o["shape"] == c["shape"] and o is not c]
        c["clue"] = clue(c["net"], [n for o in others for n in twins(c["net"], o["net"])])
        c["angles"] = angles(c, others)
    return found


def build() -> dict:
    return {"source": "our own search", "cases": [c for sid in SETS for c in cases_of(sid)]}


@lru_cache(None)
def load() -> dict:
    from .paths import bundle_root
    return json.loads((bundle_root() / "data" / "two_packs.json").read_text("utf-8"))


# ---------------- naming a cube ----------------
@lru_cache(None)
def _by_key() -> dict:
    out = {}
    for c in load()["cases"]:
        perm, turn = two._state(c["net"])
        out[c["set"], key_of(tuple(TOP.index(perm[s]) for s in TOP), tuple(turn[s] for s in TOP))] = c["id"]
    return out


def which(faces: dict) -> str | None:
    """The TCLL case on a cube, however it is held: a layer that is finished but for one corner twisted in its place.
    A few positions can be read with two different layers. Then the white one counts, as in the rest of the app."""
    other = None
    for y, tip in product(WHOLE, tc.TIPS):
        net = two._faces(two.play(faces, tc.join(tip, y)))
        try:
            perm, turn = two._state(net)
        except two.Problem:
            continue
        k = turn[4]
        if perm[4:] != (4, 5, 6) or turn[5] or sum(turn) % 3 or not k or set(perm[:4]) != set(TOP):      # the sum: DRB is not twisted
            continue
        sid = next(s for s, v in SETS.items() if v[1] == k)
        found = _by_key()[sid, key_of(tuple(TOP.index(perm[s]) for s in TOP), tuple(turn[s] for s in TOP))]
        if net["D"].count("W") == 3:
            return found
        other = other or found
    return other


if __name__ == "__main__":
    if "--clues" in sys.argv:                                                # only the words, from the file as it is
        clue_words.rewrite(OUT, write_clues)
        sys.exit()
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(data["cases"]), "cases,", sum(len(c["algs"]) for c in data["cases"]), "algs,", OUT.stat().st_size // 1024, "KB", file=sys.stderr)
