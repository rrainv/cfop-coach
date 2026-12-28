"""Triggers worth adding, found in the algs you use. Never added without asking."""
from __future__ import annotations

from pipeline.cube import parse_moves
from pipeline.triggers import LIBRARY

KNOWN_IN, UNNAMED_IN, SHOWN = 2, 4, 5      # a trigger with a name is worth it sooner than a run of moves without one


def _inside(small: tuple, big: tuple) -> bool:
    return any(big[i:i + len(small)] == small for i in range(len(big) - len(small) + 1))


def _gaps(toks: tuple, mine: list[tuple]) -> list[tuple]:
    """What is left of an alg once your triggers are taken out, longest first, as the page highlights them."""
    out, gap, i = [], [], 0
    while i < len(toks):
        hit = next((m for m in mine if toks[i:i + len(m)] == m), None)
        if hit:
            out.append(tuple(gap)); gap = []; i += len(hit)
        else:
            gap.append(toks[i]); i += 1
    return [g for g in out + [tuple(gap)] if len(g) > 2]


def suggest(algs: dict[str, str], have: list[str], refused: list[str] = ()) -> list[dict]:
    """``algs`` maps a case to the alg you use for it."""
    mine = {tuple(parse_moves(m)) for m in have}
    taken = sorted((m for m in mine if len(m) > 3), key=len, reverse=True)       # an insert of three moves is not in the way
    toks = {k: _gaps(tuple(parse_moves(a)), taken) for k, a in algs.items()}
    out_of = mine | {tuple(parse_moves(m)) for m in refused}
    where = lambda seq: [k for k, gaps in toks.items() if any(_inside(seq, g) for g in gaps)]
    named = {tuple(parse_moves(m)): label for _, label, m in LIBRARY}
    found = [(seq, name, where(seq)) for seq, name in named.items() if seq not in out_of]
    found = [f for f in found if len(f[2]) >= KNOWN_IN]
    runs = {t[i:i + n] for gaps in toks.values() for t in gaps for n in range(4, 7) for i in range(len(t) - n + 1)}
    for seq in runs - out_of - set(named):
        # a run that only starts or ends on a top turn, or is a trigger you have with a move stuck on, is not a unit
        if seq[0][0] in "Uxyz" or seq[-1][0] in "Uxyz" or any(_inside(m, seq) or _inside(seq, m) for m in mine if len(m) > 3):
            continue
        cases = where(seq)
        if len(cases) >= UNNAMED_IN:
            found.append((seq, "", cases))
    picked: list = []
    for seq, name, cases in sorted(found, key=lambda f: (not f[1], -len(f[2]) * (len(f[0]) - 1), f[0])):
        if not any(_inside(seq, p[0]) or _inside(p[0], seq) for p in picked):
            picked.append((seq, name, cases))
    return [{"moves": " ".join(s), "name": n, "cases": k} for s, n, k in picked[:SHOWN]]
