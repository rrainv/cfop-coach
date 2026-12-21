"""Real trigger decomposition of an alg into coloured chunks (exact move-sequence matches)."""
from __future__ import annotations

from .cube import parse_moves

# (kind, label, moves) in priority order; longer/more specific first.
TRIGGERS = [
    ("pll", "PLL Core", "R' F R2 U R' U' F'"),
    ("sune", "Sune", "R U R' U R U2 R'"),
    ("sune", "Anti-Sune", "R U2 R' U' R U' R'"),
    ("ru2r2", "R U2 R2", "R U2 R2"),
    ("sexy", "Sexy", "R U R' U'"),
    ("antisexy", "Anti-Sexy", "U R U' R'"),
    ("sledge", "Sledge", "R' F R F'"),
    ("hedge", "Hedge", "F R' F' R"),
    ("left", "Lefty Sexy", "L' U' L U"),
    ("wide", "Wide Trigger", "r U r'"),
    ("wide", "Wide Trigger", "r U' r'"),
    ("insert", "F2L Insert", "R U R'"),
    ("insert", "F2L Insert", "R U' R'"),
]
_PAT = [(k, l, parse_moves(m)) for k, l, m in TRIGGERS]


def chunk_alg(alg: str) -> tuple[list[dict], list[str]]:
    toks = parse_moves(alg)
    chunks: list[dict] = []
    labels: list[str] = []
    plain: list[str] = []
    i = 0

    def flush():
        if plain:
            chunks.append({"text": " ".join(plain), "kind": "plain"})
            plain.clear()

    while i < len(toks):
        for kind, label, pat in _PAT:
            if toks[i:i + len(pat)] == pat:
                flush()
                chunks.append({"text": " ".join(pat), "kind": kind})
                if label not in labels:
                    labels.append(label)
                i += len(pat)
                break
        else:
            plain.append(toks[i])
            i += 1
    flush()
    return chunks, labels
