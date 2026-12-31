"""One alg for every whole FTO top: runs the search in fto_search/ (Rust) and keeps the best algs in data/seed/fto_whole.txt.

A whole top leaves the edges and the three corners below at home. The search lists every word of up to DEPTH face turns, puts
words together that take those pieces to the same places, and so meets every alg of up to 2 * DEPTH turns. Each has an alg
that short, so the least number of turns in the file is the fewest there is. Triangles of one colour are not told apart:
many short algs swap two of them, and a search that names every sticker misses those.

top_packs.py reads the file, so Rust is needed only here. Run: python -m pipeline.fto_whole <a folder for its work>
The folder must be new. It takes about a minute, 3 GB of memory and `cargo`. Each line of the file is one top: the fewest turns, then algs."""
from __future__ import annotations

import subprocess
import sys
from collections import defaultdict
from pathlib import Path

from . import fto
from . import fto_cases as fc

HERE = Path(__file__).resolve().parent / "fto_search"
SEED = HERE.parent.parent / "data" / "seed" / "fto_whole.txt"
DEPTH, PASSES, THREADS, SECONDS = 7, 2, 8, 300
MOVES = [f + x for f in fto.FACES for x in ("", "'")]


def tables(want: list[bytes]) -> str:
    """The moves, which pieces must end at home, and the tops to look for, as the search reads them."""
    edges = [min(v) for v in fc.EDGES.values()]                               # one sticker stands for each edge
    place = {i: n for n, v in enumerate(fc.EDGES.values()) for i in v}
    corner = sorted(i for v in fc.CORNERS.values() for i in v)
    low = [min(v) for c, v in fc.CORNERS.items() if c not in fc.TOP]
    assert len(edges) == 12 and len(corner) == 24 and len(low) == 3
    lines = [["moves", *MOVES], ["opposite", *(fto.FACES.index(fto.OPPOSITE[f]) for f in fto.FACES)]]
    for m in MOVES:
        go = fto._GO[m]                                                       # where each sticker goes
        to = [place[go[e]] for e in edges]
        lines += [["go", *go], ["edge", *(to.index(p) for p in range(12))], ["corner", *(corner.index(go[i]) for i in corner)]]
    lines += [["low", *map(corner.index, low)], ["solved", *fc.SOLVED], *(["want", *s] for s in want)]
    return "\n".join(" ".join(map(str, x)) for x in lines) + "\n"


def orbits(want) -> list[list[bytes]]:
    """The tops, each with the ways to hold it."""
    seen, out = set(), []
    for s in sorted(want):
        if s not in seen:
            same = [fc.turned(s, k, True) for k in range(3)]
            seen |= set(same)
            out.append(same)
    return out


def _best(algs: set[str]) -> list[str]:
    """The easiest of the shortest, the easiest of all, and the easiest of each choice of faces."""
    least, rows = min(map(fto.length, algs)), sorted(algs, key=lambda a: (fc.cost(a), a))
    kinds = {}
    for a in rows:
        kinds.setdefault(frozenset(m.rstrip("'") for m in a.split()), a)
    keep = {*rows[:12], *[a for a in rows if fto.length(a) == least][:8], *[a for a in rows if fto.length(a) <= 10][:8], *list(kinds.values())[:10]}
    return [a for a in rows if a in keep]


def read() -> dict[bytes, tuple[int, set[str]]]:
    """Each top, held the way its algs are, with the fewest turns there are."""
    out = {}
    for line in SEED.read_text("utf-8").splitlines():
        if line and not line.startswith("#"):
            least, *algs = line.split(" | ")
            out[fc._after(fto.undo(algs[0]), fc.SOLVED)] = int(least), set(algs)
    return out


def main(work: Path) -> None:
    from .top_packs import fto_all
    want, work = sorted(fto_all()), work.resolve()
    work.mkdir(parents=True, exist_ok=True)
    out = work / "found"
    assert not out.exists() or not any(out.iterdir()), f"{out} holds an older run"
    (work / "tables.txt").write_text(tables(want), "utf-8")
    subprocess.run(["cargo", "build", "--release", "--target-dir", str(work / "target")], cwd=HERE, check=True)
    subprocess.run([work / "target" / "release" / ("fto_search.exe" if sys.platform == "win32" else "fto_search"), work / "tables.txt", out, *map(str, (DEPTH, PASSES, THREADS, SECONDS))], check=True)
    done = list(out.glob("*.txt"))
    assert len(done) == PASSES, done
    found = defaultdict(set)
    for f in done:
        for line in f.read_text("utf-8").splitlines():
            n, _, alg = line.split(" ", 2)
            found[want[int(n)]].add(alg)
    lines = ["# One line for each whole top: the fewest turns there are, then algs, the easiest first. Written by pipeline/fto_whole.py."]
    for same in orbits(want):
        algs = {" ".join(fc.tidy(fc._relabel(a, -k).split())) for k, s in enumerate(same) for a in found[s]}
        assert algs and all(fc._after(a, same[0]) == fc.SOLVED for a in algs), same[0]
        lines.append(" | ".join([str(min(map(fto.length, algs))), *_best(algs)]))
    SEED.write_text("\n".join(lines) + "\n", "utf-8", newline="\n")
    print(len(lines) - 1, "tops,", sum(x.count("|") for x in lines), "algs")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
