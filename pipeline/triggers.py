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


_META = {"sune": "#3ecf8e", "ru2r2": "#a78bfa", "sexy": "#6fa8ff", "antisexy": "#3cc5d6", "sledge": "#f08a24", "hedge": "#e7b53a",
         "pll": "#f06ba8", "left": "#ef6b6b", "wide": "#2dd4bf", "insert": "#a3aab5"}


# what everyone meets first; the rest is only offered once your own algs use it
_STARTER = ["Sexy", "Anti-Sexy", "Sledge", "Hedge", "Sune", "Anti-Sune", "F2L Insert"]
# More that many people turn as one motion. They are only offered: none of them is in the built data or highlighted until you add it.
MORE = [
    ("Wide", [("Wide Sexy", "r U R' U'"), ("Wide Anti-Sexy", "U R U' r'"), ("Wide Sledge", "r' F R F'"), ("Wide Sune", "r U R' U R U2 r'"),
              ("Wide Anti-Sune", "r U2 R' U' R U' r'"), ("Wide Trigger", "r U r'"), ("Wide Trigger", "r U' r'")]),
    ("Left hand", [("Lefty Sexy", "L' U' L U"), ("Lefty Anti-Sexy", "U' L' U L"), ("Lefty Sledge", "L F' L' F"), ("Lefty Hedge", "F' L F L'"),
                   ("Lefty Sune", "L' U' L U' L' U2 L"), ("Lefty Anti-Sune", "L' U2 L U L' U L"), ("Lefty Insert", "L' U' L"), ("Lefty Insert", "L' U L")]),
    ("Sexy with something around it", [("F Sexy F'", "F R U R' U' F'"), ("f Sexy f'", "f R U R' U' f'"), ("F Anti-Sexy F'", "F U R U' R' F'"),
                                       ("Double Sexy", "R U R' U' R U R' U'"), ("Sexy Sledge", "R U R' U' R' F R F'")]),
    ("Others", [("Back Sexy", "R' U' R U"), ("Back Anti-Sexy", "U' R' U R"), ("Back Insert", "R' U' R"), ("Back Insert", "R' U R"),
                ("R U2 R2", "R U2 R2"), ("PLL Core", "R' F R2 U R' U' F'"), ("Down Sexy", "R' D' R D")]),
]
LIBRARY = [("more", name, moves) for _, group in MORE for name, moves in group]


def default_triggers() -> list[dict]:
    """The editable trigger list the UI starts from (ids stay stable so cue chips keep resolving)."""
    seen: dict[str, int] = {}
    out = []
    for kind, label, moves in sorted((t for t in TRIGGERS if t[1] in _STARTER), key=lambda t: _STARTER.index(t[1])):
        seen[kind] = seen.get(kind, 0) + 1
        tid = "antisune" if label == "Anti-Sune" else kind if seen[kind] == 1 else f"{kind}{seen[kind]}"
        out.append({"id": tid, "name": label, "moves": moves, "color": _META[kind]})
    return out
