"""Looking back at a fewest moves attempt: which step each line of the draft took, and what else there was at that point."""
from __future__ import annotations

from . import fmc as f

MOST = 80                                 # the rules allow no solution above 80 moves
LAST = "Everything"                       # how describe() starts when only a last layer is left: EO and DR mean nothing then


def _cube(base, normal, inverse) -> list[str]:
    return [*f.undo(inverse), *base, *normal]


def _total(normal, inverse) -> int:
    return len(f.cancel([*normal, *f.undo(inverse)]))


def _goal(old: dict, new: dict, domino: bool, cut: bool = False) -> tuple[str, str]:
    """(step, what exactly) for what is there now and was not before, the furthest step first. Without ``domino`` the attempt goes
    another way, and edges that happen to be right are no step. ``cut``: these are turns of a solution, not lines somebody wrote."""
    if new["solved"]:
        return ("", "") if old["solved"] else ("end", "")
    if domino and not new["best"].startswith(LAST):
        if new["htr"] and not old["htr"]:
            return "htr", ""
        if new["dr"] and not old["dr"]:
            return "dr", new["dr"][0]
        good = [a for a in new["eo"] if not new["eo"][a]]
        if good and not old["dr"] and all(old["eo"].values()):
            return "eo", good[0]
    if domino and old["dr"] and cut:
        return "", ""                                               # after a domino only half turns and the end are steps
    if new["pieces"] <= 6 < old["pieces"]:
        return "skeleton", new["left"]
    if new["best"] and new["best"] != old["best"] and new["pieces"] < old["pieces"] and not (domino and old["dr"]):
        return "block", new["best"]
    return "", ""


def _domino(s) -> bool:
    return not any(s[1]) and not any(s[3]) and f._sl(s[2]) == f._sl(range(12))


def _is_htr(s) -> bool:
    return f._htr_far()[f._coset(tuple(s[0])), f._belt(s[2])] == 0


def _ways(goal: str, s, far: bool) -> list[list[str]]:
    """Short ways to this step for a cube held in one of the FRAMES. ``far``: no axis has all its edges good yet."""
    if goal == "eo":
        return f.eos(s, 0, 40)
    if goal == "dr":
        if not any(s[3]):
            return f.drs(s, 0, 12)
        if not far:
            return []
        table, tries = f._dr_far(), []
        for a in f.eos(s, 1, 60):
            t = f._run(s, a)
            tries.append((len(a) + table[f._co(t[1]) * 495 + f._sl(t[2])], a, t))
        return [[*a, *f.drs(t, 0, 1)[0]] for _, a, t in sorted(tries, key=lambda x: x[:2])[:4]]
    if not _domino(s):
        return []
    if goal == "htr":
        return f.htrs(s, 0, 12)
    return [[*a, *f.ends(f._run(s, a))[0]] for a in ([[]] if _is_htr(s) else f.htrs(s, 1, 40))]


def options(goal: str, base, normal, inverse, most: int = 6) -> list[dict]:
    """The shortest ways the app finds to take this step from here, on both sides: {alg, inverse, axis, moves}. Turns that cancel with
    the moves before them are not counted."""
    cube, before, best = _cube(base, normal, inverse), _total(normal, inverse), {}
    far = all(f.describe(cube)["eo"].values())

    def add(alg, inv, axis):
        alg = f.cancel(alg)
        moves = (_total(normal, [*inverse, *alg]) if inv else _total([*normal, *alg], inverse)) - before
        if (inv, axis) not in best or moves < best[inv, axis]["moves"]:
            best[inv, axis] = {"alg": " ".join(alg), "inverse": inv, "axis": axis, "moves": moves}
    if goal == "block":
        for b in f.blocks(" ".join(cube)):
            add(b["alg"].split(), b["inverse"], b["at"])
    elif goal in ("eo", "dr", "htr", "end"):
        for inv in (False, True):
            for (eo, target), names in f.FRAMES.items():
                back = f._back(names)
                for a in _ways(goal, f._cubies(f.rename(f.undo(cube) if inv else cube, names)), far):
                    add(f.rename(a, back), inv, eo if goal == "eo" else target if goal == "dr" else "")
    out, seen = [], set()
    for x in sorted(best.values(), key=lambda x: (x["moves"], x["inverse"], x["alg"])):
        if (x["alg"], x["inverse"]) not in seen:
            seen.add((x["alg"], x["inverse"]))
            out.append(x)
    return out[:most]


def _by_domino(rows: list[dict]) -> bool:
    """Does this attempt go through EO and a domino? Three pieces or a layer that are left can look like a domino by chance."""
    return any(x["dr"] and x["pieces"] > 6 and not x["best"].startswith((LAST, "2x2x3")) for x in rows) or any("eo" in x.get("note", "").lower().split() for x in rows) \
        or not any(x["best"] for x in rows)


def _parts(base, solution: list[str]) -> tuple[bool, list[tuple]]:
    """A solution without a draft, cut where a step is finished: (does it go through a domino, [(turns so far, step, what)]).
    The last turns before the end always leave blocks and often a domino, so they do not count."""
    seen = [f.describe([*base, *solution[:i]]) for i in range(1, len(solution) + 1)]
    domino, old, out = _by_domino(seen[:-7]) if any(x["dr"] for x in seen[:-7]) else False, f.describe(base), []
    for i, new in enumerate(seen, 1):
        left = len(solution) - i
        goal, what = _goal(old, new, domino, True)
        if goal in ("block", "skeleton") and left < 4:
            goal = ""
        if goal or not left:
            out.append((i, goal, what))
            old = new
    return domino, out


def _row(first, last, text, note, now, at, goal, what, pieces, old, base) -> dict:
    first_block = goal == "block" and not old["best"] and what.startswith("2x2x2")
    total = _total(*now)
    return {"first": first, "last": last, "text": text, "note": note, "normal": " ".join(now[0]), "inverse": " ".join(now[1]), "total": total,
            "used": total - _total(*at), "goal": goal, "what": what, "pieces": pieces,
            "best": options(goal, base, *at) if goal != "block" or first_block else []}


def _cut(base, solution: list[str]) -> tuple[bool, list[dict]]:
    """(on the inverse scramble, rows) for a solution alone. A way through a domino may have been found on either side; its steps
    are only seen on the right one."""
    ways = [(False, *_parts(base, solution)), (True, *_parts(f.undo(base), f.undo(solution)))]
    longest = lambda parts: max((b[0] - a[0] for a, b in zip([(0,), *parts], parts)), default=0)
    inv, _, parts = min(ways, key=lambda w: (not w[1], longest(w[2]) if w[1] else 0, w[0]))
    moves, rows, at, old = f.undo(solution) if inv else solution, [], ([], []), f.describe(base)
    for n, (i, goal, what) in enumerate(parts):
        now = ([], moves[:i]) if inv else (moves[:i], [])
        text, new = " ".join(moves[parts[n - 1][0] if n else 0:i]), f.describe(_cube(base, *now))
        rows.append(_row(n, n, f"({text})" if inv else text, "", now, at, goal, what, new["pieces"], old, base))
        old, at = new, now
    return inv, rows


def _end(scramble: str, solution: list[str], rows: list[dict]) -> dict | None:
    """The solution that was handed in, and the last row it goes on from (-1: only from the scramble)."""
    if not solution or not f.check(scramble, " ".join(solution))["ok"]:
        return None
    whole, at = f.cancel(solution), -1
    for i, x in enumerate(rows):
        rest = f.cancel([*f.undo(x["normal"].split()), *whole, *x["inverse"].split()])
        if len(rest) <= len(whole) - x["total"] + 2:                # one place where a turn cancelled may differ
            at = i
    return {"moves": len(whole), "solution": " ".join(whole), "from": at}


def steps(scramble: str, lines: list[str], solution: str = "") -> dict:
    """{own, inverse, turned, stopped, end, rows}: a row for every finished step, {first, last (lines), text, note, normal, inverse,
    total, used, goal, what, best}. ``own`` is False when there was no draft to read and the solution was cut into steps instead."""
    base = f.plain(f.parse_moves(scramble))
    try:
        typed = f.read(solution)
    except f.Unreadable:
        typed = []
    moves = f.plain(typed)
    read = f.draft(scramble, lines[:MOST])["lines"]
    out = {"own": any("normal" in x for x in read), "inverse": False, "turned": False, "stopped": None}
    if not out["own"]:
        out["inverse"], rows = _cut(base, moves) if 0 < len(moves) <= MOST else (False, [])
        return {**out, "turned": moves != typed, "end": _end(scramble, moves, rows), "rows": rows}
    rows, old, at, first = [], f.describe(base), ([], []), None
    text: list[str] = []
    domino = _by_domino([x for x in read if "normal" in x])
    for i, x in enumerate(read):
        if "error" in x or x.get("total", 0) > MOST:
            out["stopped"] = i
            break
        if x.get("empty"):
            continue
        first = i if first is None else first
        text.append(lines[i].partition("//")[0].strip())
        goal, what = _goal(old, x, domino)
        if not goal and any("normal" in y and y["total"] <= MOST for y in read[i + 1:]):
            continue                                                # a step may take several lines
        now = (x["normal"].split(), x["inverse"].split())
        rows.append(_row(first, i, " ".join(text), x["note"], now, at, goal, what, x["pieces"], old, base))
        old, at, first, text = x, now, None, []
    return {**out, "end": _end(scramble, moves, rows), "rows": rows}


def onward(scramble: str, normal: str = "", inverse: str = "") -> dict:
    """The shortest whole solution the app finds that goes on from here: {moves, solution, insert}."""
    a, b = f.plain(f.read(normal)), f.plain(f.read(inverse))
    base = f.plain(f.parse_moves(scramble))
    d = f.describe(_cube(base, a, b))
    here = f.cancel([*a, *f.undo(b)])
    if d["solved"]:
        return {"moves": len(here), "solution": " ".join(here), "insert": False}
    c = f.chain(scramble, a, b)
    out = {"moves": c["moves"], "solution": c["solution"], "insert": False}
    if d["pieces"] <= 6 and len(here) <= 40:                        # the search for insertions grows fast with the length
        for x in f.insertions(scramble, " ".join(here)).get("found", [])[:1]:
            if x["moves"] <= out["moves"]:
                out = {"moves": x["moves"], "solution": x["solution"], "insert": True}
    return out
