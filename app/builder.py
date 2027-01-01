"""A study program from what you already know and how you like to turn. Fixed rules, so the same answers always give the
same program: pick the alg that suits your hands, group cases that share a technique, start with the easiest group."""
from __future__ import annotations

from fractions import Fraction

from pipeline.cube import parse_moves

from .presets import CROSS_ALGS, CROSS_CASES, TWO_LOOK_PLL

_AVOIDABLE = {"wide": "wide moves", "slices": "slice moves", "rotations": "rotations", "lefty": "left-hand moves"}

# (stage title, the trigger labels that put an alg in it), most distinctive first
_FAMILIES = [
    ("Sunes", ("Sune", "Anti-Sune", "Wide Sune")),
    ("Wide moves", ("Wide Trigger", "Back-Slot r'")),
    ("Sledgehammers", ("Sledge", "Hedge")),
    ("Wraps with F, f or S", ("F/f/S Wrap", "S-Slice")),
    ("M slices", ("M-Slice",)),
    ("Sexy move and inserts", ("Sexy", "Anti-Sexy", "Double Trigger", "F2L Insert")),
    ("R, U and F only", ("Pure RUF", "R U2 R2 Family")),
]
_OTHER = "Longer algs"
_PLL_FAMILIES = {"Edges only": ("H", "Ua", "Ub", "Z"), "A and E": ("Aa", "Ab", "E"), "G perms": ("Ga", "Gb", "Gc", "Gd"),
                 "Neighbours swap (T, J, R, F)": ("T", "Ja", "Jb", "Ra", "Rb", "F"), "Diagonal swaps (Y, V, N)": ("Y", "V", "Na", "Nb")}
# what everyone needs before single cases pay off: enough to finish any last layer in two looks per step
_TWO_LOOK = [("2-look OLL: make the cross", CROSS_ALGS), ("2-look OLL: finish the top", CROSS_CASES), ("2-look PLL", TWO_LOOK_PLL)]
_SMALLEST, _LARGEST = 3, 7


def features(alg: str) -> set[str]:
    """What the alg asks of your hands beyond plain right-hand turning."""
    toks = parse_moves(alg)
    while toks and toks[0][0] in "xyz":            # a turn before you start is setting up, not rotating mid-alg
        toks = toks[1:]
    out = set()
    if any(t[0] in "rlfbud" or "w" in t for t in toks):
        out.add("wide")
    if any(t[0] in "MSE" for t in toks):
        out.add("slices")
    if any(t[0] in "xyz" for t in toks):
        out.add("rotations")
    if sum(t[0] in "Ll" for t in toks) >= 3:
        out.add("lefty")
    return out


def dislikes(alg: str, prefs: dict) -> set[str]:
    return {f for f in features(alg) if not prefs.get(f, True)}


def _techniques(alg: dict) -> set[str]:
    return {t for t in alg.get("triggers", []) if not t.startswith(("OLL ", "PLL "))}


def _cost(alg: dict, place: int, prefs: dict, familiar: set[str]) -> float:
    """``place`` is where the alg stands in the source's ranking: a shorter or more familiar one has to be clearly so."""
    return alg["stm"] + 4 * min(place, 3) + 20 * len(dislikes(alg["alg"], prefs)) - 1.5 * min(2, len(_techniques(alg) & familiar))


def _why(alg: dict, case: dict, prefs: dict, familiar: set[str]) -> str:
    parts = [f"{alg['stm']} moves"] + (["the usual choice"] if alg is case["algs"][0] else [])
    shared = sorted(_techniques(alg) & familiar - {"Pure RUF"})
    if shared:
        parts.append(f"uses {' and '.join(shared[:2])}, which you already do")
    against = dislikes(alg["alg"], prefs)
    if against:
        parts.append(f"every alg for this case has {' and '.join(_AVOIDABLE[f] for f in sorted(against))}")
    elif alg is not case["algs"][0] and dislikes(case["algs"][0]["alg"], prefs):     # what the usual alg would have asked
        parts.append("avoids " + " and ".join(_AVOIDABLE[f] for f in _AVOIDABLE if f in dislikes(case["algs"][0]["alg"], prefs)))
    return " ".join(f"{p[0].upper()}{p[1:]}." for p in parts)          # sentences, so that each can be translated


def _family(key: str, case: dict, alg: dict) -> str:
    if key.startswith("pll:"):
        return next((name for name, ids in _PLL_FAMILIES.items() if key[4:] in ids), "The rest")
    labels = _techniques(alg)
    return next((title for title, marks in _FAMILIES if labels & set(marks)), _OTHER)


def _chunks(items: list) -> list[list]:
    n = -(-len(items) // _LARGEST)
    size, extra = divmod(len(items), n) if n else (0, 0)
    out, at = [], 0
    for i in range(n):
        take = size + (i < extra)
        out.append(items[at:at + take])
        at += take
    return out


def _stages(puzzle: str, keys: list[str], cases: dict, cost: dict) -> list[dict]:
    families: dict[str, list[str]] = {}
    for key in keys:
        families.setdefault(_family(key, cases[key], cases[key]["algs"][cost[key][1]]), []).append(key)
    # families too small to be a stage of their own are learned together
    small = [name for name, group in families.items() if len(group) < _SMALLEST]
    if small and len(families) > 1:
        mixed = [k for name in small for k in families.pop(name)]
        if len(mixed) >= _SMALLEST or not families:
            families["Mixed" if puzzle == "oll" else "The rest"] = mixed
        else:
            nearest = max(families, key=lambda n: len(families[n]))
            families[nearest] += mixed
    ease = lambda name: (name != "Edges only", sum(cost[k][0] for k in families[name]) / len(families[name]), name)
    out = []
    for name in sorted(families, key=ease):
        # lookalikes side by side; the more common case first
        order = sorted(families[name], key=lambda k: (cases[k]["group"], -Fraction(cases[k].get("prob") or 0), cost[k][0], k))
        parts = _chunks(order)
        title = f"{puzzle.upper()}: {name}"
        out += [{"name": title if len(parts) == 1 else f"{title} ({i})", "cases": part} for i, part in enumerate(parts, 1)]
    return out


def build(cases: dict[str, dict], known: set[str], prefs: dict) -> dict:
    """``cases`` maps "oll:1" / "pll:T" to dataset cases. Returns the stages, the alg picked for each unknown case
    (its index in the case) and one line saying why."""
    familiar = {t for k in known if k in cases for t in _techniques(cases[k]["algs"][0])}
    todo = [k for k in cases if k not in known]
    cost = {}
    for key in todo:
        algs = cases[key]["algs"]
        i = min(range(len(algs)), key=lambda n: (_cost(algs[n], n, prefs, familiar), n))
        cost[key] = (_cost(algs[i], i, prefs, familiar), i)
    order = ["pll", "oll"] if prefs.get("first") == "pll" else ["oll", "pll"]
    stages, early = [], set()
    for name, keys in _TWO_LOOK:
        left = [k for k in keys if k in cost]
        if len(left) >= _SMALLEST:                       # one or two missing are no stage; they come with their family
            stages.append({"name": name, "cases": left})
            early |= set(left)
    for puzzle in order:
        keys = [k for k in todo if k.startswith(puzzle + ":") and k not in early]
        if keys:
            stages += _stages(puzzle, keys, cases, cost)
    return {"stages": stages, "algs": {k: cost[k][1] for k in todo},
            "why": {k: _why(cases[k]["algs"][cost[k][1]], cases[k], prefs, familiar) for k in todo}}
