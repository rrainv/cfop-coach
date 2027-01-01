"""Solves a cube the way the beginner route teaches it, one explained step at a time.

The white cross is worked out without algs, with white on top where you can see it. Then the cube is turned over once and
yellow stays on top: corners, middle layer, and a last layer with few algs: the yellow cross, the Anti-Sune repeated,
headlights with an Ab perm, and one U, H or Z perm. The gentler version keeps only one U perm, repeated.
tests/test_beginner.py checks it."""
from __future__ import annotations

import random

from pipeline.algs import _inv
from pipeline.cube import Cube

STAGES = ["cross", "corners", "middle", "top-cross", "top", "last-corners", "last-edges"]
COLOUR = {"Y": "yellow", "W": "white", "G": "green", "B": "blue", "O": "orange", "R": "red"}
INSERT, TO_RIGHT, TO_LEFT = "R U R' U'", "U R U' R' U' F' U F", "U' L' U L U F U' F'"
CROSS, ANTI = "F R U R' U' F'", "R U2 R' U' R U' R'"
AB = "R2 B2 R F R' B2 R F' R"                                     # the usual Ab perm without tilting the cube first
EDGES = {"Ua": "R U' R U R U R U' R' U' R2", "Ub": "R2 U R U R' U' R' U' R' U R'",
         "H": "M2 U M2 U2 M2 U M2", "Z": "M' U' M2 U' M2 U' M' U2 M2"}
UP, FRONT, RIGHT, BACK, LEFT = (0, 1, 0), (0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0)
SIDES = [FRONT, RIGHT, BACK, LEFT]
HOLD = {FRONT: "", RIGHT: "y", BACK: "y2", LEFT: "y'"}             # the cube turn that brings this side to the front
AUF = ["", "U", "U'", "U2"]


class Stuck(ValueError):
    """The cube can't be solved by turning it. The text says why."""


def _at(cube: Cube) -> dict:
    return {(p, n): c for p, n, c in cube.stickers}


def _add(*vs):
    return tuple(map(sum, zip(*vs)))


def _where(cube: Cube, piece: str) -> dict:
    """{colour: (place, side it looks to)} for the piece with these colours."""
    places: dict = {}
    for p, n, c in cube.stickers:
        places.setdefault(p, {})[c] = n
    return next({c: (p, n) for c, n in d.items()} for p, d in places.items() if set(d) == set(piece))


def at_home(cube: Cube, piece: str) -> bool:
    at = _at(cube)
    return all(at[n, n] == c for c, (_, n) in _where(cube, piece).items())


def _names(piece: str) -> str:
    words = [COLOUR[c] for c in piece]
    return " and ".join(words) if len(words) == 2 else f"{words[0]}, {words[1]} and {words[2]}"


def _join(*parts: str) -> str:
    return " ".join(p for p in parts if p)


OVER = "z2"                                                        # white to the other side, and green stays in front


def _whole(alg: str) -> int:
    return sum(m[0] not in "xyz" for m in alg.split())


def _cross_edge(cube: Cube, c: str) -> dict:
    """How the white edge with colour ``c`` gets to its place on top, with every finished edge back where it was."""
    piece, home = "W" + c, next(n for n in SIDES if _at(cube)[n, n] == c)
    (place, white), (_, other) = (_where(cube, piece)[k] for k in "W" + c)
    name, colour = _names(piece), COLOUR[c]
    if place[1] == 0:                                               # in the middle layer: the side its colour is on brings it up
        held = cube.apply(HOLD[other])
        turn = "F'" if _where(held, piece)["W"][0][0] == 1 else "F"
        shift = next(t for t in AUF if at_home(held.apply(_join(t, turn, _inv(t) if t else "")), piece))
        alg = _join(HOLD[other], shift, turn, _inv(shift) if shift else "")
        if not shift:
            return {"alg": alg, "say": f"The {name} edge is in the middle layer, with {colour} on its own side. Hold {colour} in front. One turn brings the edge up, with white on top."}
        return {"alg": alg, "say": f"The {name} edge is in the middle layer, with {colour} in front. That is not its own side, so turn the top until the place for {colour} is above it. Bring the edge up, then turn the top back."}
    if place[1] == 1 and white == UP:                               # on top, but beside the wrong centre
        held = cube.apply(HOLD[home])
        side = {RIGHT: "R", LEFT: "L", BACK: "B"}[tuple(_add(_where(held, piece)["W"][0], (0, -1, 0)))]
        down = next(t for t in ("D", "D'", "D2") if at_home(held.apply(f"{side}2 {t} F2"), piece))
        return {"alg": _join(HOLD[home], f"{side}2 {down} F2"), "say": f"The {name} edge is on top, but not above {colour}. Hold {colour} in front. Turn the edge down to the bottom, turn the bottom until it is below {colour}, and bring it up again."}
    if place[1] == 1:                                               # on top with white on the side
        held = cube.apply(HOLD[white])
        shift = next(t for t in AUF if at_home(held.apply(_join("F", t, "R", _inv(t) if t else "")), piece))
        alg = _join(HOLD[white], "F", shift, "R", _inv(shift) if shift else "")
        clear = f"Turn the top until the place for {colour} is above the right side, bring the edge up, and turn the top back." if shift else "Then the right side brings it up."
        return {"alg": alg, "say": f"The {name} edge is on top, but white is on its side. Hold that white sticker in front. Turn the front once, so that the edge goes to the middle layer on the right. {clear}"}
    held = cube.apply(HOLD[home])
    if white[1] == -1:                                              # at the bottom, white underneath
        down = next(t for t in ("", "D", "D'", "D2") if at_home(held.apply(_join(t, "F2")), piece))
        return {"alg": _join(HOLD[home], down, "F2"), "say": f"The {name} edge is at the bottom, with white underneath. Hold {colour} in front. "
                + (f"Turn the bottom until the edge is below {colour}, then turn the front twice." if down else f"The edge is already below {colour}, so turn the front twice.")}
    best = None                                                     # at the bottom, white on the side
    for side, back, front in (("R", "R'", "F'"), ("L'", "L", "F")):
        for down in ("", "D", "D'", "D2"):
            up = held.apply(_join(down, side, front))
            if not at_home(up, piece):
                continue
            beside = "W" + _at(held)[(RIGHT, RIGHT) if side == "R" else (LEFT, LEFT)]
            alg = _join(HOLD[home], down, side, front, back if at_home(held, beside) else "")
            if best is None or _whole(alg) < _whole(best[0]):
                best = alg, down, "right" if side == "R" else "left", at_home(held, beside)
    alg, down, word, restore = best
    say = f"The {name} edge is at the bottom, with white on the side. Two turns of the front would leave it wrong. Hold {colour} in front. "
    say += f"Turn the bottom until the edge is below the {word} side. " if down else f"The edge is below the {word} side. "
    say += f"The {word} side brings it to the middle layer, and the front brings it up."
    return {"alg": alg, "say": say + (f" Then turn the {word} side back, because it took a finished edge along." if restore else "")}


def _cross(cube: Cube):
    edges = ["W" + c for c in "GOBR"]
    done = [e for e in edges if at_home(cube, e)]
    white_up = _at(cube)[UP, UP] == "W"
    if len(done) == 4:
        return {"alg": OVER, "over": True, "say": "All four white edges match their sides, so the white cross is finished. Turn the whole cube over: white goes to the bottom, yellow comes to the top, and green stays in front."
                if _at(cube)[FRONT, FRONT] == "G" else "All four white edges match their sides, so the white cross is finished. Turn the whole cube over: white goes to the bottom and yellow comes to the top."} if white_up else None
    if not white_up:
        return {"alg": OVER, "over": True, "say": "You start with white, so turn the whole cube over. White comes to the top, and the side in front stays in front."}
    fit = lambda t: sum(at_home(cube.apply(t), e) for e in edges)
    turn = max(AUF, key=lambda t: (fit(t), -AUF.index(t)))
    if fit(turn) > len(done):
        n = fit(turn)
        if n == 4:
            say = "There is a whole white cross on top. Turn the top until every edge matches the side below it."
        else:
            say = f"There are white edges on top already. Turn the top until {'two of them match the sides' if n == 2 else 'one of them matches the side' if n == 1 else 'three of them match the sides'} below."
        return {"alg": turn, "say": say}
    steps = [{"piece": e, **_cross_edge(cube, e[1])} for e in edges if e not in done]
    return min(steps, key=lambda s: (_whole(s["alg"]), len(s["alg"].split())))


def _corners(cube: Cube):
    todo, best = [], None
    for i, n in enumerate(SIDES):                                   # the slot at the front right when this side is in front
        held = cube.apply(HOLD[n])
        at = _at(held)
        piece = "W" + at[FRONT, FRONT] + at[RIGHT, RIGHT]
        if at_home(held, piece):
            continue
        todo.append((n, held))
        if _where(held, piece)["W"][0][1] != 1:
            continue
        turn = next(t for t in AUF if _where(held.apply(t), piece)["W"][0] == (1, 1, 1))
        times, after = 1, held.apply(turn).apply(INSERT)
        while not at_home(after, piece):
            times, after = times + 1, after.apply(INSERT)
        if best is None or times < best[0]:
            best = times, n, turn, piece
    if not todo:
        return None
    if best:
        times, n, turn, piece = best
        often = {1: "once", 3: "three times", 5: "five times"}[times]
        place = f"Hold the place between the {COLOUR[piece[1]]} and the {COLOUR[piece[2]]} centre at the front right."
        return {"piece": piece, "alg": _join(HOLD[n], turn, *[INSERT] * times),
                "say": f"{place} The {_names(piece)} corner {'goes above it when you turn the top' if turn else 'is already above it'}. Then do {INSERT} {often}, until white is underneath."}
    for n, held in todo:                                            # every corner left sits below, in the wrong place or twisted
        if "W" in {c for (p, _), c in _at(held).items() if p == (1, -1, 1)}:
            return {"stuck": True, "alg": _join(HOLD[n], INSERT),
                    "say": f"No white corner is left on top, but one sits wrong at the bottom. Hold it at the front right and do {INSERT} once, and it comes up."}
    raise AssertionError("a white corner is on top or at the bottom")


def _middle(cube: Cube):
    at, best = _at(cube), None
    for n in SIDES:                                                 # an edge without yellow, above any side
        place = _add(UP, n)
        top, side = at[place, UP], at[place, n]
        if "Y" in (top, side):
            continue
        face = next(s for s in SIDES if at[s, s] == side)
        held = cube.apply(HOLD[face])
        turn = next(t for t in AUF if _where(held.apply(t), side + top)[side] == (_add(UP, FRONT), FRONT))
        if best is None or AUF.index(turn) < AUF.index(best[0]):
            best = turn, face, side, top, _at(held)[RIGHT, RIGHT] == top
    if best:
        turn, face, side, top, right = best
        return {"piece": side + top, "alg": _join(HOLD[face], turn, TO_RIGHT if right else TO_LEFT),
                "say": f"The {_names(side + top)} edge shows {COLOUR[side]} on its side. Hold the {COLOUR[side]} centre in front{' and turn the top until they match' if turn else ', and they match'}. "
                       f"Its top is {COLOUR[top]}, and {COLOUR[top]} is on the {'right' if right else 'left'}, so it goes {'right' if right else 'left'}."}
    for n in SIDES:
        held = cube.apply(HOLD[n])
        m = _at(held)
        if (m[(1, 0, 1), FRONT], m[(1, 0, 1), RIGHT]) != (m[FRONT, FRONT], m[RIGHT, RIGHT]):
            return {"stuck": True, "alg": _join(HOLD[n], TO_RIGHT),
                    "say": "Every edge on top has yellow, but one in the middle layer sits wrong. Hold it at the front right and do the moves for the right side once. It comes out on top."}
    return None


def _yellow(cube: Cube, corners: bool) -> list:
    at = _at(cube)
    return [p for (p, n), c in at.items() if n == UP and c == "Y" and p != UP and (0 not in p) == corners]


def _top_cross(cube: Cube):
    edges = _yellow(cube, False)
    if len(edges) == 4:
        return None
    if len(edges) % 2:
        raise Stuck("One edge is flipped, and turning can't do that. Most likely a sticker was entered wrong, so compare once more. If every sticker is right, the cube was put together wrong: take one edge out, flip it and put it back.")
    if not edges:
        return {"alg": CROSS, "say": "Only the yellow centre. Do it from anywhere, and you get an L."}
    line = _add(*edges)[0] == 0 and _add(*edges)[2] == 0
    want = {(-1, 1, 0), (1, 1, 0)} if line else {(0, 1, -1), (-1, 1, 0)}
    hold = next(h for h in HOLD.values() if set(_yellow(cube.apply(h), False)) == want)
    return {"alg": _join(hold, CROSS), "say": "A yellow line. Hold it from left to right, and this makes the cross." if line
            else "A yellow L. Hold it at the back and left. This time you get a line."}


def _top(cube: Cube):
    up = _yellow(cube, True)
    if len(up) == 4:
        return None
    if len(up) == 3:
        raise Stuck("One corner is twisted, and turning can't do that. Most likely a sticker was entered wrong, so compare once more. If every sticker is right, twist one yellow corner by hand until it fits.")
    spot = (1, 1, -1), UP if len(up) == 1 else RIGHT                # the corner at the back right decides how to hold it
    hold = next((h for h in HOLD.values() if _at(cube.apply(h))[spot] == "Y"), None)
    if hold is None:
        raise Stuck("One corner is twisted, and turning can't do that. Compare the stickers once more.")
    say = {1: "One yellow corner on top. Hold it at the back right", 0: "No yellow corner on top. Turn the cube until the back right corner shows yellow on the right side",
           2: "Two yellow corners on top. Turn the cube until the back right corner shows yellow on the right side"}[len(up)]
    ends = len(_yellow(cube.apply(_join(hold, ANTI)), True)) == 4
    return {"name": "Anti-Sune", "alg": _join(hold, ANTI), "say": f"{say} and do the Anti-Sune. " + ("This time it finishes the top." if ends else {0: "Then you have two.", 2: "Then you have one.", 1: "Then you have one again, and the next round finishes it."}[len(up)])}


def _row(at: dict, n) -> list[str]:
    return [at[(n[0] or i, 1, n[2] or i), n] for i in (-1, 0, 1)]


def _last_corners(cube: Cube):
    at = _at(cube)
    lights = [n for n in SIDES if _row(at, n)[0] == _row(at, n)[2]]
    if len(lights) == 4:
        return None
    if not lights:
        return {"alg": AB, "say": "No side has two corners of the same colour. Do the moves from anywhere, and then one side does."}
    n = {FRONT: LEFT, RIGHT: FRONT, BACK: RIGHT, LEFT: BACK}[lights[0]]      # in front when the headlights are on the right
    return {"alg": _join(HOLD[n], AB), "say": f"Two {COLOUR[_row(at, lights[0])[0]]} corners on one side: those are the headlights. Hold them on the right."}


def _last_edges(cube: Cube, gentle: bool):
    at = _at(cube)
    solid = [n for n in SIDES if len(set(_row(at, n))) == 1]
    if len(solid) == 4:
        turn = next(t for t in AUF if cube.apply(t).is_solved())
        return {"alg": turn, "say": "Turn the top until everything lines up."} if turn else None
    def held(n):
        m = _at(cube.apply(HOLD[n]))
        corners = {s: _row(m, s)[0] for s in SIDES}
        return next((s for s in SIDES if corners[s] == _row(m, FRONT)[1]), None)      # the side the front edge belongs to
    if solid:
        n = {FRONT: BACK, BACK: FRONT, RIGHT: LEFT, LEFT: RIGHT}[solid[0]]
        goes = held(n)
        if goes not in (LEFT, RIGHT) or len(solid) > 1:
            raise Stuck("Two edges are swapped, and turning can't do that. Most likely a sticker was entered wrong, so compare once more. If every sticker is right, the cube was put together wrong.")
        name = "Ua" if goes == RIGHT or gentle else "Ub"
        where = "right" if goes == RIGHT else "left"
        say = f"One side is finished. Hold it at the back. The edge in front belongs on the {where}" + (
            ". Do this, and look again." if gentle and goes == LEFT else ", so this one finishes the edges.")
        return {"name": name, "alg": _join(HOLD[n], EDGES[name]), "say": say}
    goes = held(FRONT)
    if gentle:
        return {"name": "Ua", "alg": EDGES["Ua"], "say": "No side is finished. Do it from anywhere, and then one side is."}
    if goes == BACK:
        if any(held(n) != BACK for n in SIDES):
            raise Stuck("Two edges are swapped, and turning can't do that. Compare the stickers once more.")
        return {"name": "H", "alg": EDGES["H"], "say": "No side is finished, and every edge belongs on the opposite side. That is the H perm. Hold it any way you like."}
    n = next((s for s in SIDES if held(s) == RIGHT and held({FRONT: RIGHT, RIGHT: BACK, BACK: LEFT, LEFT: FRONT}[s]) == LEFT), None)
    if n is None:
        raise Stuck("Two edges are swapped, and turning can't do that. Compare the stickers once more.")
    return {"name": "Z", "alg": _join(HOLD[n], EDGES["Z"]), "say": "No side is finished, and every edge belongs next door. That is the Z perm. Hold it so that the edge in front belongs on the right."}


def _next(cube: Cube, stage: str, gentle: bool):
    return {"cross": _cross, "corners": _corners, "middle": _middle, "top-cross": _top_cross,
            "top": _top, "last-corners": _last_corners, "last-edges": lambda c: _last_edges(c, gentle)}[stage](cube)


def walk(cube: Cube, gentle: bool = False, first: str = STAGES[0], last: str = STAGES[-1]) -> list[dict]:
    """Every step from here to the end of ``last``: {stage, say, alg}, and name, piece or stuck where they apply."""
    out, stages = [], STAGES[STAGES.index(first):STAGES.index(last) + 1]
    if cube.is_solved() and first == STAGES[0]:
        return out
    for stage in stages:
        for _ in range(16):
            step = _next(cube, stage, gentle)
            if step is None:
                break
            out.append({"stage": stage, **step})
            cube = cube.apply(step["alg"])
        else:
            raise Stuck("This cube can't be solved by turning it. Compare the stickers once more.")
    return out


# ---------------- your own cube, sticker by sticker ----------------
_ORDER = "URFDLB"
CENTRES = {"U": "Y", "R": "O", "F": "G", "D": "W", "L": "R", "B": "B"}


def valid_faces(faces) -> bool:
    return (isinstance(faces, dict) and set(faces) == set(_ORDER) and all(isinstance(v, str) and len(v) == 9 and set(v) <= set(COLOUR) for v in faces.values())
            and all(faces[f][4] == c for f, c in CENTRES.items()))


def from_faces(faces: dict) -> Cube:
    """Six faces read as seen from outside, held yellow up and green in front (the same order ``Cube.net`` writes)."""
    return Cube.from_facelets("".join(faces[f] for f in _ORDER), {c: c for c in COLOUR})


def problem(faces: dict) -> dict | None:
    """What is wrong with the stickers, and where: {"problem", "marks"}. ``marks`` are like F0 to F8."""
    text = "".join(faces.values())
    if off := [c for c in COLOUR if text.count(c) != 9]:
        return {"problem": "There are 9 stickers of every colour. Here it is different. " + " ".join(f"{COLOUR[c].capitalize()}: {text.count(c)}." for c in off), "marks": []}
    spots: dict = {}
    tagged = {f: [f"{f}{i}" for i in range(9)] for f in _ORDER}
    marks = Cube.from_facelets([t for f in _ORDER for t in tagged[f]], {t: t for f in _ORDER for t in tagged[f]})
    for (p, n, c), (_, _, mark) in zip(from_faces(faces).stickers, marks.stickers):
        spots.setdefault(p, []).append((n, c, mark))

    def turning(p, stickers) -> str:
        """The colours of a piece in the order they go round it, so a mirrored corner differs from a real one."""
        if len(stickers) < 3:
            return "".join(sorted(c for _, c, _ in stickers))
        by = {next(i for i in range(3) if n[i]): c for n, c, _ in stickers}
        ring = by[0] + by[1] + by[2] if p[0] * p[1] * p[2] > 0 else by[0] + by[2] + by[1]
        return min(ring[i:] + ring[:i] for i in range(3))

    real: dict = {}
    for p, n, c in Cube.solved().stickers:
        real.setdefault(p, []).append((n, c, ""))
    exist, seen, bad = {turning(p, s) for p, s in real.items() if len(s) > 1}, {}, []
    for p, s in spots.items():
        if len(s) < 2:
            continue
        key = turning(p, s)
        if key not in exist:
            bad.append(s)
        elif key in seen:
            bad += [s, seen[key]]
        seen[key] = s
    if bad:
        return {"problem": "These pieces can't all be on one cube. Compare the marked ones with yours." if len(bad) > 1 else "This piece doesn't exist. Compare it with yours.",
                "marks": sorted({m for s in bad for _, _, m in s})}
    return None


def undo(algs: str) -> str:
    return " ".join(_inv(m) for m in reversed(algs.split()))


def setup_for(cube: Cube, steps: list[dict]) -> str:
    """Moves that take a solved cube, yellow up and green in front, to this one. Long, but only the picture uses it."""
    algs = _join(*[s["alg"] for s in steps])
    end = cube.apply(algs)
    return undo(_join(algs, HOLD[end._centre_normal("G")]))


def practice(stage: str, gentle: bool = False) -> dict:
    """A cube that is ready for this stage, as a scramble for a solved cube."""
    from pipeline import randstate
    i = STAGES.index(stage)
    while True:
        cube = Cube.solved().apply([random.choice("RLUDFB") + random.choice(["", "2", "'"]) for _ in range(25)])
        before = walk(cube, gentle, last=STAGES[i - 1]) if i else []
        cube = cube.apply(_join(*[s["alg"] for s in before])).held()
        if steps := walk(cube, gentle, first=stage, last=stage):
            break
    if randstate.ready():
        return {"setup": randstate.scramble_for(cube.facelets()), "steps": steps}
    rest = steps + (walk(cube.apply(_join(*[s["alg"] for s in steps])), gentle, first=STAGES[i + 1]) if i + 1 < len(STAGES) else [])
    return {"setup": setup_for(cube, rest), "steps": steps}
