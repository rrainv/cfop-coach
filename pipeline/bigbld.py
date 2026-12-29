"""4x4 and 5x5 blindfolded: the kinds of piece (orbits), their letters, tracing a memo, holds and scrambles.

A position is the colour string of ``nxn``. Letters are Speffz, A to X, one place per letter:

  ``corner``  one letter per sticker, as on the 3x3           ``midge``  the middle edges of the 5x5, one per sticker
  ``wing``    one letter per wing: of its two stickers only the one in the family of the U sticker of UFr (that is C)
  ``x``       the centres on the diagonals                    ``t``      the other centres of the 5x5

On each side A, B, C, D run clockwise from the top (from the top left for corners and x-centres). A memo letter means
"swap the buffer with this place", so two letters are one three-cycle: the buffer's piece goes to the first place, the
piece there to the second, and that one back. Centres of one colour look the same, so several letters are often right."""
from __future__ import annotations

from functools import lru_cache

from . import nxn

ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWX"
_FACE_ORDER = "ULFRBD"                                     # Speffz: ABCD on U, EFGH on L, IJKL on F, ...
ORBITS = {4: ("corner", "wing", "x"), 5: ("corner", "midge", "wing", "x", "t")}
CENTRES = ("x", "t")
BUFFERS = {"corner": "E", "midge": "B", "wing": "K", "x": "C", "t": "C"}   # LUB, UR, DFr (its F sticker), Ufr, Uf
_AXIS = {f: i for i, faces in enumerate(("RLM", "UDE", "FBS")) for f in faces}
_ORDER = ["R", "Rw", "2R", "M", "2L", "Lw", "L", "U", "Uw", "2U", "E", "2D", "Dw", "D", "F", "Fw", "2F", "S", "2B", "Bw", "B"]


# ---------------- moves ----------------
def axis(move: str) -> int:
    return _AXIS[move.lstrip("23").rstrip("2'w")[0]]


def split(move: str) -> tuple[str, int]:
    """('2R', 3) for 2R'."""
    if move.endswith("'"):
        return move[:-1], 3
    return (move[:-1], 2) if move.endswith("2") else (move, 1)


def cancel(moves: list[str]) -> list[str]:
    """Merge turns of one layer, also across other turns about the same axis, and write those in one order."""
    out: list[tuple[str, int]] = []
    for tok in moves:
        base, turns = split(tok)
        i = len(out) - 1
        while i >= 0 and out[i][0] != base and axis(out[i][0]) == axis(base):
            i -= 1
        if i >= 0 and out[i][0] == base:
            total = (out[i][1] + turns) % 4
            if total:
                out[i] = (base, total)
            else:
                del out[i]
        else:
            out.append((base, turns))
    start = 0
    for i in range(1, len(out) + 1):
        if i == len(out) or axis(out[i][0]) != axis(out[start][0]):
            out[start:i] = sorted(out[start:i], key=lambda t: _ORDER.index(t[0]))
            start = i
    return [b + {1: "", 2: "2", 3: "'"}[t] for b, t in out]


def invert(moves: list[str]) -> list[str]:
    return [b + {1: "'", 2: "2", 3: ""}[t] for b, t in map(split, reversed(moves))]


# ---------------- places and letters ----------------
def _spots(orbit: str, n: int) -> list[tuple[int, int]]:
    e = n - 1
    return {"corner": [(0, 0), (0, e), (e, e), (e, 0)],
            "midge": [(0, n // 2), (n // 2, e), (e, n // 2), (n // 2, 0)],
            "wing": [(0, 1), (1, e), (e, e - 1), (e - 1, 0)],
            "x": [(1, 1), (1, e - 1), (e - 1, e - 1), (e - 1, 1)],
            "t": [(1, n // 2), (n // 2, e - 1), (e - 1, n // 2), (n // 2, 1)]}[orbit]


@lru_cache(None)
def index(orbit: str, n: int) -> dict:
    """{letter: number of its sticker in the position string}."""
    if orbit not in ORBITS.get(n, ()) and not (n == 3 and orbit == "corner"):
        raise ValueError(f"the {n}x{n} has no {orbit} orbit here")
    rc = [(nxn.SIDES.index(f), r, c) for f in _FACE_ORDER for r, c in _spots(orbit, n)]
    return {x: f * n * n + r * n + c for x, (f, r, c) in zip(ALPHA, rc)}


def _det(a, b, c) -> int:
    return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])


@lru_cache(None)
def stickers(orbit: str, n: int) -> dict:
    """{letter: every sticker of the piece at that place, the lettered one first, the rest in the same turning order}."""
    pl = nxn.places(n)
    at: dict = {}
    for i, (p, _) in enumerate(pl):
        at.setdefault(p, []).append(i)
    out = {}
    for x, i in index(orbit, n).items():
        rest = [j for j in at[pl[i][0]] if j != i]
        if len(rest) == 2 and _det(pl[i][1], pl[rest[0]][1], pl[rest[1]][1]) < 0:
            rest.reverse()
        out[x] = (i, *rest)
    return out


def piece(orbit: str, n: int, letter: str) -> frozenset:
    return frozenset(stickers(orbit, n)[letter])


def orbit_of(i: int, n: int) -> str:
    """Which kind of piece a sticker is on. The second sticker of a wing is a wing too."""
    for orbit in ORBITS[n]:
        if any(i in s for s in stickers(orbit, n).values()):
            return orbit
    return "fixed"


def letter_of(i: int, orbit: str, n: int) -> str:
    """The letter of the place this sticker is in. For a wing's unlettered sticker, the wing's letter."""
    return next(x for x, s in stickers(orbit, n).items() if i in s)


def to_user(scheme: str, letters) -> list[str]:
    return [scheme[ALPHA.index(x)] for x in letters]


# ---------------- holds and scrambles ----------------
@lru_cache(None)
def turn_to(n: int, top: str = "W", front: str = "G") -> str:
    """The rotation to this hold from the way a scramble is done: white on top, green in front."""
    for r in nxn.rotations():
        s = nxn.play(f"z2 {r}", 3)
        if s[4] == nxn.COLOUR.get(top, top) or s[4] == top:
            if s[22] == front:
                return r
    raise ValueError("no such hold")


@lru_cache(None)
def target(n: int, top: str = "W", front: str = "G") -> str:
    """The finished cube as the solver holds it."""
    return nxn.play(f"z2 {turn_to(n, top, front)}", n)


def held(scramble: str, n: int, top: str = "W", front: str = "G", turn: str = "") -> str:
    """The scrambled cube in the solver's hands. The scramble is done with white on top and green in front, as on the
    timer and in 3x3 blindfolded. The fixed centres decide the hold on the 5x5. The 4x4 has none, so any further
    ``turn`` of the whole cube is allowed there."""
    s = nxn.play(scramble, n, nxn.play("z2", n))
    if n % 2:
        k, mid = n * n, n * n // 2
        want = target(n, top, front)
        for r in nxn.rotations():
            t = nxn.play(r, n, s)
            if t[mid::k] == want[mid::k]:
                return t
        raise ValueError("no such hold")
    return nxn.play(turn, n, nxn.play(turn_to(n, top, front), n, s))


def holds(state: str, n: int, want: str, buffer: str = BUFFERS["x"]) -> list[dict]:
    """The 24 ways to hold a 4x4, with how many x-centres are not home and how many letters they take."""
    out = []
    for r in nxn.rotations():
        s = nxn.play(r, n, state)
        out.append({"turn": r, "unsolved": sum(s[i] != want[i] for i in index("x", n).values()),
                    "letters": len(memo(s, n, "x", want, buffer)["letters"])})
    return out


def scramble(n: int, rng) -> str:
    """Random moves and then a random turn of the whole cube, as blindfolded scrambles need."""
    return f"{nxn.scramble(n, rng)} {rng.choice(nxn.rotations())}".strip()


# ---------------- tracing ----------------
def _swap(s: list, n: int, orbit: str, a: str, b: str) -> None:
    st = stickers(orbit, n)
    for i, j in zip(st[a], st[b]):
        s[i], s[j] = s[j], s[i]


def _home(s: list, n: int, orbit: str, want: str, letter: str) -> str:
    """Where the piece sticker now at this place belongs."""
    st = stickers(orbit, n)
    mine, rest = s[st[letter][0]], sorted(s[i] for i in st[letter][1:])
    return next(x for x, q in st.items() if want[q[0]] == mine and sorted(want[i] for i in q[1:]) == rest)


def _next(s: list, n: int, orbit: str, want: str, buffer: str) -> tuple[str, list[str]]:
    """("follow" | "new cycle" | "done", every letter that is right now)."""
    at, st = index(orbit, n), stickers(orbit, n)
    b = at[buffer]
    if orbit in CENTRES:
        c = s[b]
        unsolved = [x for x, i in at.items() if x != buffer and s[i] != want[i]]
        if c != want[b]:
            return "follow", [x for x in unsolved if want[at[x]] == c]
        nexts = [x for x in unsolved if s[at[x]] != c]
        return ("new cycle" if nexts else "done"), nexts
    home = _home(s, n, orbit, want, buffer)
    if piece(orbit, n, home) != piece(orbit, n, buffer):
        return "follow", [home]
    nexts = [x for x in at if piece(orbit, n, x) != piece(orbit, n, buffer) and any(s[i] != want[i] for i in st[x])]
    return ("new cycle" if nexts else "done"), nexts


def _hides(s: list, n: int, orbit: str, buffer: str, letter: str, letters: list) -> bool:
    """An extra centre letter that changes nothing to the eye, to make their number even."""
    at = index(orbit, n)
    return orbit in CENTRES and len(letters) % 2 == 1 and letter != buffer and letter != letters[-1] and s[at[letter]] == s[at[buffer]]


def trace(state: str, n: int, orbit: str, letters, want: str, buffer: str | None = None) -> dict:
    """Follow a memo letter by letter. Returns the index of the first wrong letter (or None), the situation after the
    right ones and every letter that is right next. Any order that solves the orbit is accepted."""
    buffer = buffer or BUFFERS[orbit]
    s, done, wrong = list(state), [], None
    for i, x in enumerate(letters):
        situation, nexts = _next(s, n, orbit, want, buffer)
        if x not in nexts and not (situation == "done" and _hides(s, n, orbit, buffer, x, done)):
            wrong = i
            break
        _swap(s, n, orbit, buffer, x)
        done.append(x)
    situation, nexts = _next(s, n, orbit, want, buffer)
    return {"wrong": wrong, "state": situation, "next": nexts}


def memo(state: str, n: int, orbit: str, want: str, buffer: str | None = None) -> dict:
    """One good memo: {"letters", "turned"}. ``turned``: corners or middle edges twisted or flipped in their own place,
    one letter each. Centres are always an even number of letters, since two equal centres may trade places."""
    buffer = buffer or BUFFERS[orbit]
    s, at, st, letters = list(state), index(orbit, n), stickers(orbit, n), []
    while True:
        situation, nexts = _next(s, n, orbit, want, buffer)
        if orbit in CENTRES:
            # do not bring the buffer's own colour there while there is another choice: that ends the cycle
            nexts = sorted(nexts, key=lambda x: s[at[x]] == want[at[buffer]])
        elif situation == "new cycle":
            nexts = [x for x in nexts if piece(orbit, n, _home(s, n, orbit, want, x)) != piece(orbit, n, x)]
        if situation == "done" or not nexts:
            break
        _swap(s, n, orbit, buffer, nexts[0])
        letters.append(nexts[0])
    if orbit in CENTRES and len(letters) % 2:
        letters.append(next(x for x in at if _hides(s, n, orbit, buffer, x, letters)))
    turned, seen = [], {piece(orbit, n, buffer)}
    for x in at:
        if piece(orbit, n, x) not in seen and orbit in ("corner", "midge") and any(s[i] != want[i] for i in st[x]):
            seen.add(piece(orbit, n, x))
            turned.append(x)
    return {"letters": letters, "turned": turned}


def replay(state: str, n: int, orbit: str, letters, buffer: str | None = None) -> str:
    """The position after shooting these letters, as plain swaps."""
    s, buffer = list(state), buffer or BUFFERS[orbit]
    for x in letters:
        _swap(s, n, orbit, buffer, x)
    return "".join(s)


def edge_swap_wings(state: str, buffer: str, letter: str) -> str:
    """What the 3x3 parity step of the 5x5 does to the wings: it turns outer sides only, so the two wings beside the
    middle edge in the buffer trade places with the two beside the middle edge ``letter``."""
    n, pl, mid, wing = 5, nxn.places(5), stickers("midge", 5), index("wing", 5)
    s = list(state)
    for side in (0, 1):                                     # the lettered sticker of a wing on each face of the edge
        i, j = (next(w for w in wing.values() if pl[w][1] == pl[mid[x][side]][1]
                     and sum(abs(u - v) for u, v in zip(pl[w][0], pl[mid[x][side]][0])) == 2) for x in (buffer, letter))
        a, b = letter_of(i, "wing", n), letter_of(j, "wing", n)
        _swap(s, n, "wing", a, b)
    return "".join(s)


def memo_all(state: str, n: int, want: str, buffers: dict | None = None) -> dict:
    """Every orbit, with which of them are odd. On the 5x5 with odd middle edges the wings are traced as they will be
    after the 3x3 parity step, which is done before them."""
    buf = {**BUFFERS, **(buffers or {})}
    out: dict = {}
    for orbit in ORBITS[n]:
        s = state
        if orbit == "wing" and n == 5 and len(out["midge"]["letters"]) % 2:
            s = edge_swap_wings(state, buf["midge"], out["midge"]["letters"][-1])
        out[orbit] = memo(s, n, orbit, want, buf[orbit])
    out["parity"] = {o: len(out[o]["letters"]) % 2 == 1 for o in ORBITS[n] if o not in CENTRES}
    return out
