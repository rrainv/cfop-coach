"""The other icon styles of the menu and the buttons: WCA, Solid, Two-tone, Puzzle and None.

    python -m pipeline.icons        writes web/icon-styles.css

web/icons.css stays the "Line" style and the list of which button has which icon. This file draws every one of those icons
again, on the same 24 grid. A style replaces the --i-name variables, so a button keeps its selector. The buttons that share
a line icon but do different jobs get their own drawing in the new styles (SPLIT and EVENTS).

The event icons of the WCA style are not ours: they are the files in pipeline/wca_icons, from https://github.com/cubing/icons
(commit 85445524), under the MIT licence that is kept beside them and copied into the stylesheet."""
from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import quote

WEB = Path(__file__).resolve().parent.parent / "web"
WCA_FILES = Path(__file__).resolve().parent / "wca_icons"
STYLES = ("wca", "line", "solid", "two", "puzzle", "none")


# ---------- shapes ----------
def box(x, y, w, h, r=1.2):
    """A rounded rectangle."""
    return (f"M{x + r} {y}h{w - 2 * r}a{r} {r} 0 0 1 {r} {r}v{h - 2 * r}a{r} {r} 0 0 1 -{r} {r}"
            f"h-{w - 2 * r}a{r} {r} 0 0 1 -{r} -{r}v-{h - 2 * r}a{r} {r} 0 0 1 {r} -{r}z")


def disc(x, y, r):
    return f"M{x - r} {y}a{r} {r} 0 1 0 {2 * r} 0a{r} {r} 0 1 0 -{2 * r} 0z"


# numerals, on an 8 by 11 box
DIGITS = {"2": ((1, 3), "Q1 1 4 1Q7 1 7 3.4Q7 5 5.4 6.6L1 10H7"), "4": ((5.6, 10), "V1L1 7.3H7.6"),
          "5": ((6.6, 1), "H2L1.5 5.2Q2.6 4.4 4 4.4Q7 4.4 7 7.2Q7 10 4 10Q2.2 10 1 9"),
          "6": ((6.2, 1.4), "Q1.2 2 1.2 7Q1.2 10 4.1 10Q7 10 7 7.4Q7 4.9 4.3 4.9Q2.2 4.9 1.3 6.6"), "7": ((1, 1), "H7L3 10")}


def digit(n: str, x: float, y: float, s: float) -> str:
    """A numeral with its top left corner at x, y, scaled by s."""
    start, rest = DIGITS[n]
    at = lambda px, py: f"{x + px * s:.2f} {y + py * s:.2f}"
    out, px, py = "M" + at(*start), *start
    for cmd, args in re.findall(r"([QLHV])([^QLHV]*)", rest):
        v = [float(a) for a in args.split()]
        if cmd == "H": px = v[0]; out += "L" + at(px, py)
        elif cmd == "V": py = v[0]; out += "L" + at(px, py)
        else: px, py = v[-2:]; out += cmd + " ".join(at(v[i], v[i + 1]) for i in range(0, len(v), 2))
    return out


def band(y: float, h: float) -> str:
    """A blindfold, h high, with its top at y."""
    b = y + h
    return f"M2 {y + 1}Q12 {y - 1} 22 {y + 1}V{b - 1.5}Q18 {b + 1} 14 {b - 1}Q12 {b - 3} 10 {b - 1}Q6 {b + 1} 2 {b - 1.5}z"


# ---------- the drawings ----------
def I(fill="", cut="", line="", hole="", w=1.8):
    """fill: the body. cut: lines taken out of the body. hole: parts taken out. line: strokes of their own."""
    return {"fill": fill, "cut": cut, "line": line, "hole": hole, "w": w}


def number(n):
    return I(box(2.5, 2.5, 19, 19, 3), cut=digit(n, 7, 5, 1.27), w=2.7)


ICONS = {
    # events
    "ev-333": I(box(3, 3, 18, 18, 2), cut="M9 3V21M15 3V21M3 9H21M3 15H21", w=1.6),
    "ev-two": number("2"), "ev-four": number("4"), "ev-five": number("5"), "ev-six": number("6"), "ev-seven": number("7"),
    "ev-oh": I("M7.5 14V5.5a1.6 1.6 0 013.2 0V4a1.6 1.6 0 013.2 0v1.5a1.6 1.6 0 013.2 0V9a1.6 1.6 0 013.2 0v6a6.500 6.500 0 01-6.500 6.500h-1.500a6.500 6.500 0 01-5.200-2.600L3.600 14.600a1.600 1.600 0 012.500-2z",
               cut="M10.7 5.5V11.5M13.9 5.5V11.5M17.1 9V12", w=1),
    "ev-pyra": I("M12 2L23 21H1z", cut="M6.5 11.5H17.5L12 21z"),
    "ev-skewb": I(box(3, 3, 18, 18, 2), cut="M12 3L21 12L12 21L3 12z"),
    "ev-mega": I("M12 1.5L22.5 9.1L18.5 21.5H5.5L1.5 9.1z", cut="M12 7.5L16.8 11L15 16.6H9L7.2 11zM12 1.5V7.5M22.5 9.1L16.8 11M18.5 21.5L15 16.6M5.5 21.5L9 16.6M1.5 9.1L7.2 11", w=1.3),
    "ev-fto": I("M12 1L23 12L12 23L1 12z", cut="M1 12H23M12 1V23"),
    "ev-sq": I(box(3, 3, 18, 18, 2), cut="M8.5 3L15.5 21M3 15L21 9"),
    "ev-bld": I(band(7, 10), cut="M5 11.5q2.2 2.4 4.4 0M14.6 11.5q2.2 2.4 4.4 0", w=1.6),
    "ev-fourbld": I(band(2.5, 7), line=digit("4", 7.5, 11.5, 1.05)),
    "ev-fivebld": I(band(2.5, 7), line=digit("5", 7.8, 11.5, 1.05)),
    "ev-mbld": I(band(3, 7) + band(14, 7)),
    "ev-fmc": I(box(3, 4, 18, 3.8) + box(3, 10.1, 12, 3.8) + box(3, 16.2, 7, 3.8)),
    # pages
    "book": I("M2.5 5a2 2 0 012-2H9a3 3 0 013 2 3 3 0 013-2h4.500a2 2 0 012 2v13.500H15a3 3 0 00-3 2.500 3 3 0 00-3-2.500H2.500z", cut="M12 5V21", w=1.6),
    "sets": I("M12 2.5L22 7.5L12 12.5L2 7.5z", line="M3 12.5L12 17L21 12.5M3 17L12 21.5L21 17"),
    "roux": I(box(2.5, 7, 6.5, 14) + box(15, 7, 6.5, 14), line="M12 3V7M12 11V15M12 19V21"),
    "top": I(box(7, 7, 10, 10, 1.5), line="M8 3H16M8 21H16M3 8V16M21 8V16"),
    "swap": I(line="M4 8H19M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"),
    "pair": I(box(2.5, 2.5, 10, 10, 1.5) + box(11.5, 11.5, 10, 10, 1.5)),
    "plus": I("M9 2.5h6V9h6.500v6H15v6.500H9V15H2.500V9H9z"),
    "sun": I(disc(12, 12, 4.8), line="M12 2V3.500M12 20.500V22M2 12H3.500M20.500 12H22M5 5l1 1M18 18l1 1M19 5l-1 1M6 18l-1 1"),
    "stairs": I("M2.5 21.5V15h6.3V9h6.4V3h6.3v18.500z"),
    "cap": I("M12 3.5L23 9L12 14.500L1 9zM5.500 13L12 16.300L18.500 13v4.500q-6.500 5-13 0z", line="M21.500 10V16"),
    "list": I(box(2.5, 3.5, 4.5, 4.5) + box(2.5, 9.8, 4.5, 4.5) + box(2.5, 16.1, 4.5, 4.5), line="M11 5.800H21M11 12H21M11 18.300H21"),
    "bulb": I("M8.500 17.500V15.500C6.500 14 5 12 5 9.500a7 7 0 0114 0c0 2.500-1.500 4.500-3.500 6v2z", line="M9.500 21h5"),
    "target": I(disc(12, 12, 10), cut=disc(12, 12, 5.6), line="M12 11.900v.2", w=2),
    "reviews": I(line="M20 12a8 8 0 11-2.400-5.700M20 3v4.500h-4.500M8.500 12.500l2.500 2.500 4.500-5"),
    "wand": I("M17 2l1.300 3.200L21.500 6.500l-3.200 1.300L17 11l-1.300-3.200L12.500 6.500l3.200-1.300zM6 3l.9 2.100L9 6l-2.100.9L6 9l-.9-2.100L3 6l2.100-.9z",
              line="M4.500 19.500L13 11M19 15v3M17.500 16.500h3"),
    "memo": I("M12 5A3.200 3.200 0 006 6.500 3.500 3.500 0 003.800 12 3.600 3.600 0 006 18.500 3.200 3.200 0 0012 19a3.200 3.200 0 006-.5 3.600 3.600 0 002.200-6.500A3.500 3.500 0 0018 6.500 3.200 3.200 0 0012 5z",
              cut="M12 5V19M7.500 11H12M12 14h4.500", w=1.4),
    "type": I(line="M3 19L8 5L13 19M4.800 14.500h6.400M21 11.500V19M21 15.200a2.800 3.300 0 10-5.600 0 2.800 3.300 0 005.600 0z"),
    "note": I("M5 2.500h9.500L20 8v13.500H5z", cut="M14 2.500V8.500H20M8.500 13h8M8.500 17h5", w=1.6),
    "search": I(disc(10, 10, 7.8), hole=disc(10, 10, 4), line="M16 16l5 5"),
    "probe": I(disc(15, 13.5, 5.5), hole=disc(15, 13.5, 2.3), line="M3 5h11M3 10.500h4M3 16h3M19 17.500l3 3"),
    "clock": I(disc(12, 13.5, 8.5), cut="M12 9V13.500L15.500 15.500", line="M9.500 2.500h5M12 2.500V5"),
    "attempt": I("M6.500 3h11v3L13.500 12l4 6v3h-11v-3l4-6-4-6z", line="M4.500 3h15M4.500 21h15"),
    "chart": I("M3 21.500V15l5.500-6 4 4L21 3.500v18z"),
    "results": I(box(2.5, 12, 5.4, 9.5) + box(9.3, 3, 5.4, 18.5) + box(16.1, 8, 5.4, 13.5)),
    "sliders": I(disc(15, 7, 3.4) + disc(9, 17, 3.4), line="M3.500 7H12M18 7h2.500M3.500 17H6M12 17h8.500"),
    "gear": I("M18.700 10.100L22 10.200V13.800L18.700 13.900L18.100 15.500L20.400 17.900L17.900 20.400L15.500 18.100L13.900 18.700L13.800 22H10.200L10.100 18.700L8.500 18.100L6.100 20.400L3.600 17.900L5.900 15.500L5.300 13.900L2 13.800V10.200L5.300 10.100L5.900 8.500L3.600 6.100L6.100 3.600L8.500 5.900L10.100 5.300L10.200 2H13.800L13.900 5.300L15.500 5.900L17.900 3.600L20.400 6.100L18.100 8.500z",
              hole=disc(12, 12, 3.4)),
    "keys": I(box(1.5, 4.5, 21, 15, 2.5), cut="M5.500 9.500h.1M9.800 9.500h.1M14.100 9.500h.1M18.400 9.500h.1M7 15h10", w=2.2),
    # the older cube names, for any button that takes one directly
    "cube": I("M12 2l9 5v10l-9 5-9-5V7z", cut="M3 7l9 5 9-5M12 12v10"),
    "cube2": number("2"), "cube4": number("4"), "cube5": number("5"), "cube6": number("6"), "cube7": number("7"),
    # buttons
    "play": I("M6.500 3.500L20.500 12L6.500 20.500z"),
    "pause": I(box(5.5, 4, 4.8, 16) + box(13.7, 4, 4.8, 16)),
    "copy": I(box(8, 8, 13.5, 13.5, 2), line="M15.500 4.500V3.500h-12v12h1"),
    "check": I(line="M4.500 12.500l5 5L19.500 7"),
    "flag": I("M6 4c4-2 7 2 13 0v10c-6 2-9-2-13 0z", line="M6 21.500V4"),
    "x": I(line="M6 6l12 12M18 6L6 18"),
    "trash": I("M5.800 8h12.400l-1 13.500H6.800z", cut="M10.200 11v7M13.800 11v7", line="M4.500 5h15M9.500 5V2.800h5V5", w=1.6),
    "mark": I("M3 21l1.300-5.500L15.500 4.300l4.200 4.200L8.500 19.700z", cut="M13 6.800l4.200 4.200", line="M13.500 21H21", w=1.4),
    "left": I(line="M15 5.500L8.500 12l6.500 6.500"), "right": I(line="M9 5.500L15.500 12L9 18.500"),
    "up": I(line="M12 20V5M5.500 11L12 4.500l6.500 6.500"), "down": I(line="M12 4v15M5.500 13l6.500 6.500 6.500-6.500"),
    "back": I(line="M20 12H5M11 5.500L4.500 12l6.500 6.500"),
    "start": I("M19.500 4.500L8.500 12l11 7.500z", line="M5 5v14"),
    "skip": I("M4.500 4.500L15.500 12l-11 7.500z", line="M19 5v14"),
    "again": I(line="M19.500 12a7.500 7.500 0 11-2.300-5.400L19.500 9M19.500 3.500V9H14"),
    "columns": I(box(2.5, 3.5, 19, 17, 2), cut="M12 3.500v17", w=2),
    "share": I(box(4, 13.5, 16, 8, 1.5), cut="M12 12v4.500", line="M12 15.500V3M7.500 7.500L12 3l4.500 4.500", w=4),
    "save": I(box(4, 16.5, 16, 5, 1.5), line="M12 2.500v11M7.500 9.500L12 14l4.500-4.500"),
    "add": I(line="M12 4.500v15M4.500 12h15"),
}

# the line names of the event icons, used only by a button that takes one directly
ICONS.update({k: ICONS[f"ev-{e}"] for k, e in (("hand", "oh"), ("pyra", "pyra"), ("skewb", "skewb"), ("mega", "mega"), ("fto", "fto"), ("sq", "sq"), ("blind", "bld"), ("few", "fmc"))})


# ---------- the puzzles, seen from the front corner ----------
def poly(*points) -> str:
    return "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in points) + "z"


def cube_faces(cx, cy, r):
    """The three faces of a cube seen from a corner, each as its corner point and two edge vectors."""
    w, h = r * .866, r * .5
    c = (cx, cy)
    return [((cx - w, cy - h), (w, -h), (w, h)), ((cx - w, cy - h), (w, h), (0, r)), (c, (w, -h), (0, r))]   # top, left, right


def stickers(n, cx=12, cy=12, r=11.5, gap=.9) -> str:
    out = ""
    for o, a, b in cube_faces(cx, cy, r):
        m = gap / 2 / r                                     # half a gap, in parts of an edge
        for i in range(n):
            for j in range(n):
                at = lambda u, v: (o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v)
                u0, u1, v0, v1 = i / n + m, (i + 1) / n - m, j / n + m, (j + 1) / n - m
                out += poly(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1))
    return out


def cube_shape(cx=12, cy=12, r=11.5) -> str:
    w, h = r * .866, r * .5
    return poly((cx, cy - r), (cx + w, cy - h), (cx + w, cy + h), (cx, cy + r), (cx - w, cy + h), (cx - w, cy - h))


def svg(body: str) -> str:
    return "url(\"data:image/svg+xml," + quote(f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>{body}</svg>", safe=" ='/:-.,()") + "\")"


def stroke(d: str, width: float, colour="%s") -> str:
    return f"<path d='{d}' fill='none' stroke='#000' stroke-width='{width:g}' stroke-linecap='round' stroke-linejoin='round'/>".replace("#000", "#000" if colour == "%s" else colour)


def masked(shape: str, cut: str = "", hole: str = "", w: float = 1.8, over: str = "") -> str:
    """The shape with lines and parts taken out of it, then whatever is drawn over it."""
    if not (cut or hole):
        return (f"<path d='{shape}'/>" if shape else "") + over
    out = (stroke(cut, w) if cut else "") + (f"<path d='{hole}'/>" if hole else "")
    return f"<mask id='m'><path fill='#fff' d='M-2-2H26V26H-2z'/>{out}</mask><path mask='url(#m)' d='{shape}'/>{over}"


def solid(d: dict) -> str:
    return svg(masked(d["fill"], d["cut"], d["hole"], d["w"], stroke(d["line"], 2.6) if d["line"] else ""))


def two(d: dict) -> str:
    soft = f"<path d='{d['fill']}{d['hole']}' fill-opacity='.32' fill-rule='evenodd'/>" if d["fill"] else ""
    lines = d["fill"] + d["cut"] + d["hole"] + d["line"]
    return svg(soft + stroke(lines, 1.7 if d["fill"] else 2))


def badge(cube: str, n: str) -> str:
    """A cube with its size in the bottom right corner."""
    return svg(masked(cube, hole=box(9.5, 8.5, 17, 17, 2), over=stroke(digit(n, 12.2, 10.3, 1.22), 2.7)))


def blindfolded(cube: str, n: str = "") -> str:
    """A cube with a blindfold across it, and the size below for the bigger ones."""
    y, h = (4.5, 7) if n else (8, 7.5)
    over = f"<path d='{band(y, h)}'/>" + (stroke(digit(n, 12.6, 13, 1), 2.6) if n else "")
    hole = band(y - 1.4, h + 2.8) + (box(10, 11.5, 15, 14, 2) if n else "")
    return svg(masked(cube, hole=hole, over=over))


def puzzles() -> dict[str, str]:
    three = stickers(3, gap=1)
    face_mid = lambda o, a, b: poly(*[(o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v) for u, v in ((.5, 0), (1, .5), (.5, 1), (0, .5))])
    skewb = "".join(face_mid(*f) for f in cube_faces(12, 12, 11.5))
    edges = "M12 12L2 6.25M12 12L22 6.25M12 12V23.5"
    sq_cuts = "M2 10L12 15.8L22 10M2 14L12 19.8L22 14M9 1.5L15 11.5M6 9L18 4.5"
    dodeca = poly((12, .5), (18.8, 2.7), (23, 8.4), (23, 15.6), (18.8, 21.3), (12, 23.5), (5.2, 21.3), (1, 15.6), (1, 8.4), (5.2, 2.7))
    cup = "<path d='M2 13.5Q4 23 12 23Q20 23 22 13.5Q20 12.5 19 14.5Q17.500 18.500 12 18.500Q6.500 18.500 5 14.5Q4 12.500 2 13.5z'/>"
    out = {
        "333": svg(f"<path d='{three}'/>"),
        "two": badge(stickers(2, gap=1.1), "2"),
        "oh": svg(f"<path d='{stickers(2, 12, 8.6, 8.4, .9)}'/>" + cup),
        "pyra": svg(masked("M12 1.5L23.5 21.5H.5z", cut="M12 14.8V1.5M12 14.8L23.5 21.5M12 14.8L.5 21.5M6.25 11.5L12 14.8L17.75 11.5M12 21.5V14.8", w=1.2)),
        "skewb": svg(masked(cube_shape(), cut=skewb + edges, w=1.2)),
        "mega": svg(masked(dodeca, cut="M12 6.5L17.5 10.5L15.4 17H8.6L6.5 10.5zM12 .5V6.5M23 8.4L17.5 10.5M18.8 21.3L15.4 17M5.2 21.3L8.6 17M1 8.4L6.5 10.5", w=1.2)),
        "fto": svg(masked("M12 .5L23.5 12L12 23.5L.5 12z", cut="M.5 12H23.5M12 .5V23.5M6.25 6.25H17.75M6.25 17.75H17.75", w=1.2)),
        "sq": svg(masked(cube_shape(), cut=edges + sq_cuts, w=1.1)),
        "bld": blindfolded(three),
        "fourbld": blindfolded(stickers(4, gap=.7), "4"),
        "fivebld": blindfolded(stickers(5, gap=.55), "5"),
        "mbld": svg(f"<path d='{cube_shape(12, 6.6, 6.2)}{cube_shape(6.2, 16.8, 6.2)}{cube_shape(17.8, 16.8, 6.2)}'/>"),
        "fmc": svg(f"<path d='{stickers(2, 15.5, 15.5, 8.2, .9)}'/>" + stroke("M3 3.500H19M3 9H10M3 14.500H6", 2.6)),
    }
    out.update({k: badge(stickers(n, gap=g), str(n)) for k, n, g in (("four", 4, .7), ("five", 5, .55), ("six", 6, .45), ("seven", 7, .4))})
    return out


def tone(c: str) -> str:
    return f"color-mix(in srgb,var(--c-{c}) 76%,var(--fg))"           # quieter than a sticker, and readable on both themes


def turns(at: str, *parts: tuple[str, int], start: int = 0) -> str:
    stops = ",".join(f"{tone(c)} 0 {deg}deg" for c, deg in parts)
    return f"conic-gradient(from {start}deg at {at},{stops})"


INK = "linear-gradient(currentColor,currentColor)"
CUBE = turns("50% 50%", ("Y", 120), ("O", 240), ("G", 360), start=-60)


def paint(event: str) -> str:
    """The colours behind a puzzle's shape. They are the app's own sticker colours, so the colour-blind set is respected."""
    if event in ("two", "four", "five", "six", "seven"):
        return f"{INK} 100% 100%/60% 62% no-repeat,{CUBE}"
    return {"oh": f"linear-gradient(transparent 0 66%,currentColor 66%),{turns('50% 36%', ('Y', 120), ('O', 240), ('G', 360), start=-60)}",
            "pyra": turns("50% 62%", ("O", 120), ("Y", 240), ("G", 360)),
            "fto": turns("50% 50%", ("O", 90), ("G", 180), ("O", 270), ("Y", 360)),
            "mega": turns("50% 50%", ("Y", 72), ("O", 144), ("G", 216), ("O", 288), ("G", 360), start=-36),
            "bld": f"linear-gradient(transparent 0 32%,currentColor 32% 66%,transparent 66%),{CUBE}",
            "fourbld": f"{INK} 100% 100%/55% 50% no-repeat,linear-gradient(transparent 0 16%,currentColor 16% 50%,transparent 50%),{CUBE}",
            "fivebld": f"{INK} 100% 100%/55% 50% no-repeat,linear-gradient(transparent 0 16%,currentColor 16% 50%,transparent 50%),{CUBE}",
            "mbld": f"{turns('50% 27%', ('Y', 120), ('O', 240), ('G', 360), start=-60)} 0 0/100% 50% no-repeat,"
                    f"{turns('50% 40%', ('Y', 120), ('O', 240), ('G', 360), start=-60)} 0 100%/50% 50% no-repeat,"
                    f"{turns('50% 40%', ('Y', 120), ('O', 240), ('G', 360), start=-60)} 100% 100%/50% 50% no-repeat",
            "fmc": f"linear-gradient(135deg,currentColor 0 46%,transparent 46%),{turns('65% 65%', ('Y', 120), ('O', 240), ('G', 360), start=-60)}",
            }.get(event, CUBE)


# ---------- which button gets which ----------
EVENTS = ("333", "oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "fto", "sq", "bld", "fmc", "fourbld", "fivebld", "mbld")
SPLIT = {"#tabs [data-tab=sets]": "sets", "#tabs [data-tab=roux]": "roux", "#tabs [data-tab=due]": "reviews",
         "#tabs [data-sub=attempt]": "attempt", "#tabs [data-sub=results]": "results", "#tabs [data-tab=fmc][data-sub=finder]": "probe",
         "#tabs [data-tab=fourbld][data-sub=finder]": "wand", "#tabs [data-tab=fivebld][data-sub=finder]": "wand"}        # these two are case finders
WCA = {"333": "333", "oh": "333oh", "two": "222", "four": "444", "five": "555", "six": "666", "seven": "777", "pyra": "pyram", "skewb": "skewb", "mega": "minx",
       "fto": "fto", "sq": "sq1", "bld": "333bf", "fmc": "333fm", "fourbld": "444bf", "fivebld": "555bf", "mbld": "333mbf"}      # our event: its file
NEW = ":is([data-icons=wca],[data-icons=solid],[data-icons=two],[data-icons=puzzle])"

EXTRA = """/* words only: the menu keeps its indents, and buttons on the pages keep their line icons */
[data-icons=none] #tabs button::before{display:none}
[data-icons=none] #tabs button{padding-top:7px;padding-bottom:7px;padding-left:14px}
[data-icons=none] #tabs .evbody button{padding-left:26px}
@media (max-width:480px){[data-icons=none] #tabs button{padding-left:10px}[data-icons=none] #tabs .evbody button{padding-left:18px}}
/* the samples in Settings */
.isym{display:inline-block;flex:none;width:16px;height:16px;background:currentColor;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}
#iconstyles{display:grid;gap:6px;width:100%}
#iconstyles button{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;text-align:left;background:var(--surface);border-color:var(--line);padding:9px 12px}
#iconstyles button:hover{background:var(--raised)}
#iconstyles button.on{background:var(--raised);border-color:var(--fg)}
#iconstyles b{font-weight:600;min-width:70px}
#iconstyles .isamples{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;color:var(--muted)}
#iconstyles button.on .isamples{color:var(--fg)}
.field.iconfield{display:block}.iconfield>span{display:block;margin-bottom:8px}
"""


def wca(event: str) -> str:
    text = (WCA_FILES / f"{WCA[event]}.svg").read_text("utf-8").strip().replace('"', "'")
    return "url(\"data:image/svg+xml," + quote(text, safe=" ='/:-.,()") + "\")"


def line_vars(icons_css: str) -> dict[str, str]:
    return dict(re.findall(r'^\s*--i-([\w-]+):(url\(".*"\));$', icons_css, re.M))


def block(selector: str, items: dict[str, str]) -> str:
    return selector + "{\n" + "".join(f"  --i-{k}:{v};\n" for k, v in items.items()) + "}\n"


def build(icons_css: str | None = None) -> str:
    line = line_vars(icons_css if icons_css is not None else (WEB / "icons.css").read_text("utf-8"))
    missing = set(line) - set(ICONS)
    assert not missing, f"no drawing for {sorted(missing)}"
    puzzle = puzzles()
    css = "/* Built by python -m pipeline.icons. Do not edit: change the shapes there. The line style is web/icons.css. */\n"
    css += "/* The event icons of the WCA style: https://github.com/cubing/icons\n\n" + (WCA_FILES / "LICENSE").read_text("utf-8").strip() + "\n*/\n"
    css += block("[data-icons=line]", line)
    css += block("[data-icons=wca],[data-icons=solid],[data-icons=puzzle]", {k: solid(d) for k, d in ICONS.items()})
    css += block("[data-icons=two]", {k: two(d) for k, d in ICONS.items()})
    css += block("[data-icons=wca]", {f"ev-{e}": wca(e) for e in EVENTS})
    css += block("[data-icons=puzzle]", {f"ev-{e}": puzzle[e] for e in EVENTS})
    css += "".join(f'{NEW} #tabs [data-toggle="{e}"]{{--i:var(--i-ev-{e})}}\n' for e in EVENTS)
    css += "".join(f"{NEW} {sel}{{--i:var(--i-{name})}}\n" for sel, name in SPLIT.items())
    css += "".join(f'[data-icons=puzzle] #tabs [data-toggle="{e}"]::before,[data-icons=puzzle] .isym[data-pz="{e}"]{{background:{paint(e)}}}\n' for e in EVENTS)
    return css + EXTRA


if __name__ == "__main__":
    (WEB / "icon-styles.css").write_text(build(), "utf-8", newline="\n")
