"""The cross with one hand: any cross you find is played on the simulator and set beside the ones that turn easily.

The app looks at every cross of the shortest length and one move more, each from the four ways to hold the cube, because
a turn of the whole cube costs nothing during the inspection."""
import random

from .cross import MOVES, _index, _step, _table, _to_state, random_scramble
from .cube import Cube
from .oh_cases import cost

HOLDS = {"": "FRBL", "y": "RBLF", "y2": "BLFR", "y'": "LFRB"}     # which side of the first hold is in front, on the right, at the back, on the left
MOST = 400                                                         # ways looked at for one scramble


def make(rng: random.Random) -> dict:
    return {"kind": "cross", "setup": random_scramble(rng, 20)}


def _found(scramble: str) -> list[list[str]]:
    """Crosses of the shortest length, then those one move longer."""
    dist, start, out = _table(), _to_state(scramble, "D"), []

    def go(s, path, left, cap):
        if len(out) >= cap:
            return
        if not left:
            if dist[_index(s)] == 0:
                out.append(path)
            return
        for m in MOVES:
            if path and (path[-1][0] == m[0] or path[-1][0] + m[0] in ("UD", "LR", "FB")):      # sides across from each other in one order only
                continue
            t = _step(s, m)
            if dist[_index(t)] <= left - 1:
                go(t, path + [m], left - 1, cap)

    least = dist[_index(start)]
    go(start, [], least, MOST // 2)
    go(start, [], least + 1, MOST)
    return out


def _idle(path: list[str], start) -> bool:
    """Whether the cross is made without one of the turns too."""
    dist = _table()
    for i in range(len(path)):
        s = start
        for m in path[:i] + path[i + 1:]:
            s = _step(s, m)
        if dist[_index(s)] == 0:
            return True
    return False


def ways(scramble: str, hand: str = "left", keep: int = 3) -> list[dict]:
    """The crosses that cost one hand the least, each with the turn of the whole cube before it. The turn is free."""
    out, start = {}, _to_state(scramble, "D")
    for path in _found(scramble):
        if _idle(path, start):
            continue
        for hold, sides in HOLDS.items():
            name = {old: new for new, old in zip("FRBL", sides)}
            alg = " ".join(name.get(m[0], m[0]) + m[1:] for m in path)
            out.setdefault(alg if not hold else f"{hold} {alg}", (cost(alg, hand), len(path), len(hold), hold))
    best = sorted(out.items(), key=lambda x: (*x[1], x[0]))[:keep]
    return [{"alg": alg.strip(), "moves": n, "cost": c} for alg, (c, n, _, _) in best]


def done(cube: Cube) -> bool:
    """The four bottom edges are in, each beside the centre of its colour."""
    home = {(p, n): x for p, n, x in Cube.solved().stickers}
    return all(home[p, n] == x for p, n, x in cube.held().stickers if p[1] == -1 and 0 in (p[0], p[2]))


def judge(hand: str, scramble: str, text: str) -> dict:
    """Whether the moves make a cross on white, and the easy ones. Turns of the whole cube at the start are free."""
    moves = text.split()
    while moves and moves[0][0] in "xyz":
        moves = moves[1:]
    out = {"moves": sum(t[0] not in "xyz" for t in moves), "cost": cost(" ".join(moves), hand) if moves else 0, "best": ways(scramble, hand), "ok": False}
    if done(Cube.solved().apply(f"{scramble} {text}")):
        out["ok"] = True
    else:
        out["why"] = "The cross is not finished after that."
    return out
