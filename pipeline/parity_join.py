"""Parity of the 4x4 together with the OLL or PLL that follows. The parity alg can be started from each of the four sides, and every side
leaves another case. This finds what each one leaves, and puts the easiest first.

    python -m pipeline.parity_join        adds it to data/big_cases.json (pipeline.big_cases does the same at its end)

It adds the set "ollp", 54 cases: the top has one or three yellow edges, and 27 ways for the corners go with each. To the 22 cases of PLL
parity it adds `way`, for someone who has no alg for them yet. Every alg is the one of the library, played on the simulator to the end."""
from __future__ import annotations

import json
import re
import sys
from functools import lru_cache

from . import nxn
from .big_cases import OUT, ROOT, TOP, _join, _net, fits
from .handcost import cost
from .nxn import as_three, faces, invert, play
from .recognition import SAID, look

N, TURN = 4, .8                                                              # what a turn of the top before the parity alg costs
EDGE, CORNER = {1: "back", 5: "right", 7: "front", 3: "left"}, {0: "back left", 2: "back right", 6: "front left", 8: "front right"}


def lift(alg: str) -> str:
    """A 3x3 alg for a 4x4 whose edges are joined: a wide turn takes three layers, a middle layer is both inner ones."""
    return re.sub(r"\b([rludfb])", lambda m: f"3{m[1].upper()}w", alg)


@lru_cache(None)
def _stages() -> dict:
    return json.loads((ROOT / "data" / "cfop_dataset.json").read_text("utf-8"))["stages"]


def _turned(s: str, t: str) -> str:
    return play(t, N, s) if t else s


def mask(s: str) -> str:
    """Where yellow shows: the top, then the back, the right, the front and the left side, as pipeline.recognition reads it."""
    t = as_three(s, N)
    side = {f: t[9 * i:9 * i + 3] for i, f in enumerate(nxn.SIDES)}
    return "".join("1" if c == "Y" else "0" for c in t[:9] + side["B"][::-1] + side["R"] + side["F"] + side["L"])


def _relative(s: str) -> str:
    """The sides without naming their colours: only how they follow each other counts."""
    t, order = as_three(s, N), "GOBR"
    row = "".join(t[9 * nxn.SIDES.index(f):][:3] for f in "FRBL")
    return min("".join(str((order.index(c) + k) % 4) for c in row) for k in range(4))


@lru_cache(None)
def after(kind: str) -> dict[str, tuple]:
    """{what the top looks like: (case, the turn before its alg, the alg)}, with the first alg of every OLL or PLL."""
    read, out = {"oll": mask, "pll": _relative}[kind], {}
    out[read(nxn.solved(N))] = ("", "", "")
    for c in _stages()[kind]:
        alg = c["algs"][0]["alg"]
        for t in TOP:                                                        # the last turn of the top is not part of the case
            s = play(invert(f"{t} {lift(alg)}", N), N)
            now = out.get(read(s))
            if now is None or now[0] == str(c["id"]) and len(t) < len(now[1]):
                out[read(s)] = (str(c["id"]), t, alg)
    return out


def _holds(s: str, kind: str, parity: str) -> list[dict]:
    """What the parity alg leaves from each side, the easiest first."""
    read, out = {"oll": mask, "pll": _relative}[kind], []
    for t in TOP:
        cid, turn, alg = after(kind)[read(play(parity, N, _turned(s, t)))]
        out.append({"turn": t, "then": cid, "before": turn, "alg": alg, "cost": (cost(alg) if alg else 0) + (.5 if turn else 0)})
    return sorted(out, key=lambda x: x["cost"] + (TURN if x["turn"] else 0))


def _says(kind: str, cid: str) -> str:
    return "nothing: the top is yellow" if not cid and kind == "oll" else "a solved top" if not cid else f"OLL {cid}" if kind == "oll" else f"the {cid} perm"


def _clue(s: str) -> str:
    """The edges first, then the corners of the top, then the front and the right side."""
    m = mask(s)
    up, dark = [EDGE[i] for i in EDGE if m[i] == "1"], [EDGE[i] for i in EDGE if m[i] == "0"]
    corners = [CORNER[i] for i in CORNER if m[i] == "1"]
    edges = f"Three yellow edges, and the dark one is at the {dark[0]}." if len(up) == 3 else f"One yellow edge, at the {up[0]}."
    count = {0: "No corner is yellow", 4: "All four corners are yellow"}.get(len(corners)) or (
        f"The {corners[0]} corner is yellow" if len(corners) == 1 else f"The corners at the {_join(corners)} are yellow")
    front, right = look(m)
    return f"{edges} {count}. In front, {SAID[front]}. On the right, {SAID[right]}."


def _every(parity: str) -> dict[str, str]:
    """All tops with an odd number of yellow edges, one state for each, however the top is turned."""
    first, algs = play(invert(parity, N), N), [invert(lift(c["algs"][0]["alg"]), N) for c in _stages()["oll"]]
    key = lambda s: min(mask(_turned(s, k)) for k in TOP)
    out, new = {key(first): first}, [first]
    while new and len(out) < 54:                                             # an OLL backwards leads from one of them to another
        now, new = new, []
        for s in now:
            for t in TOP:
                for a in algs:
                    x = play(a, N, _turned(s, t))
                    if out.setdefault(key(x), x) is x:
                        new.append(x)
    if len(out) != 54:
        raise ValueError(f"{len(out)} tops in place of 54")
    return out


def _tail(alg: str) -> str:
    """The alg as it stands on a 4x4, without a turn of the whole cube that only starts it."""
    return " ".join(nxn.parse(lift(alg), N))


def joined(parity: str) -> list[dict]:
    rows = []
    for s in _every(parity).values():
        holds = _holds(s, "oll", parity)
        s = _turned(s, holds[0]["turn"])                                    # the picture shows the best one, so nothing has to be turned first
        rows.append((s, _holds(s, "oll", parity)))
    up = lambda s: sum(mask(s)[i] == "1" for i in EDGE)
    yellow = lambda s: sum(mask(s)[i] == "1" for i in CORNER)
    # the id and the number come from the top itself, so that they stay when another first alg changes which side is best
    own = lambda s: min(mask(_turned(s, t)) for t in TOP)
    rows.sort(key=lambda r: (-up(r[0]), -yellow(r[0]), own(r[0])))
    out = []
    for i, (s, holds) in enumerate(rows, 1):
        algs = []
        for h in holds:
            text = " ".join(x for x in (parity, h["before"], _tail(h["alg"])) if x)
            t = fits(s, f"{h['turn']} {text}", N, "oll")
            if t is None or t[0]:
                raise ValueError(f"case {i}: {h} does not end with a yellow top")
            algs.append({"alg": text, "turn": h["turn"], "last": "", "moves": nxn.length(text, N), "shortest": False, "from": "app",
                         "then": [f"OLL {h['then']}" if h["then"] else "", f"{h['before']} {_tail(h['alg'])}".strip()]})
        setup = invert(algs[0]["alg"], N)
        state = play(setup, N)
        if mask(state) != mask(s):
            raise ValueError(f"case {i}: the setup gives another top")
        out.append({"id": f"ollp-{int(own(s), 2):06x}", "set": "ollp", "group": "One flipped edge" if up(s) == 3 else "Three flipped edges", "name": f"Top {i}", "also": [],
                    "hold": "Hold it like the picture.", "clue": _clue(s), "setup": setup, "net": _net(state), "algs": algs,
                    "angles": [{"turn": t, "net": _net(_turned(state, t)), "clue": f"The parity alg leaves {_says('oll', next(h['then'] for h in holds if h['turn'] == t))}."} for t in TOP[1:]]})
    return out


def _other_way(c: dict, swap: str) -> dict:
    """A second alg for a case of PLL parity with one: the parity alg first, then a perm that the listed alg does not use."""
    state = play(c["setup"], N)
    hold = next(h for h in _holds(state, "pll", swap) if _tail(h["alg"]) not in c["algs"][0]["alg"])
    text = " ".join(x for x in (swap, hold["before"], _tail(hold["alg"])) if x)
    turn, last = fits(state, text, N, "pll")
    return {"alg": text, "turn": turn, "last": last, "moves": nxn.length(text, N), "shortest": False, "from": "app"}


def add(data: dict) -> dict:
    four = [c for c in data["four"] if c["set"] != "ollp"]
    first = {c["id"]: c["algs"][0]["alg"] for c in four}
    swap = first["pll-opposite-edges"]
    for c in four:
        if c["set"] == "pll" and c["id"] != "pll-opposite-edges":
            h = _holds(play(c["setup"], N), "pll", swap)[0]
            c["way"] = f"{'Turn the top ' + h['turn'] + ', then do' if h['turn'] else 'Do'} the alg for opposite edges. It leaves {_says('pll', h['then'])}."
            if len(c["algs"]) == 1:
                c["algs"].append(_other_way(c, swap))
    return {**data, "four": four + joined(first["oll-front"])}


if __name__ == "__main__":
    done = add(json.loads(OUT.read_text("utf-8")))
    OUT.write_text(json.dumps(done, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(done["four"]), "cases of the 4x4", file=sys.stderr)
