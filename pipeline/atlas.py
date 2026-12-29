"""Atlas, the teacher of the guides: the figure of the logo, standing, in five poses.

    python -m pipeline.atlas          writes web/atlas.js

Drawn from the logo's own parts (pipeline/logo.py) and coloured by the page in the same way. He carries no cube and never
points with a finger."""
from __future__ import annotations

import json
import math
import re

from .logo import WEB, cut, part


def _logo_head(x, y, turn, mood):
    h = part([(-30,-20),(-14,-38),(8,-41),(25,-30),(38,-3,'c'),(28,1,'c'),(32,7),(27,11),(32,16),(30,22),(41,48,'c'),(18,44),(2,30),(-10,26),(-20,46),(-38,42),(-42,14),(-38,-6)],4)
    h += cut([(-34,-14),(-8,-20),(26,-26)],2)+cut([(-33,-9),(-8,-15),(28,-21)],2)
    h += ''.join(f'<circle class="i" cx="{a}" cy="{b}" r="3" stroke-width="1.7"/>' for a, b in ((22,-14),(15,-12.5),(8,-11),(1,-9.5),(-6,-8)))
    if mood == 'glad': h += cut([(11,-2),(19,-6.5),(27,-2)],2.6)
    else:
        px, py = {'up': (21.5,-6), 'you': (18.5,-3.5)}.get(mood, (21,-3.5))
        h += f'<path class="b" d="M11 -3Q20 -11 29 -4Q20 3 11 -3Z"/><circle class="e" cx="{px}" cy="{py}" r="2.4"/>'
    h += cut([(24,12),(14,10),(6,2),(2,-6)],2)
    h += cut([(32,9),(27,14.5),(19,13)],2.4) if mood in ('glad','talk') else cut([(30,11),(24,11)],1.8)
    for a in ([(24,17),(28,30),(37,44)],[(17,16),(20,30),(27,43)],[(10,10),(11,26),(18,39)],[(4,4),(3,18),(8,31)]): h += cut(a,1.6)
    h += cut([(-4,2),(-9,-3),(-13,3),(-9,10),(-5,8)],2)
    for a in (-18,-25,-32): h += cut([(a,-4),(a-4,10),(a+2,24),(a-2,40)],1.6)
    for a, b in ((-14,-36),(-3,-39),(9,-39)): h += cut([(a,b),(a+2,-28),(a+3,-22)],1.5)
    return f'<g transform="translate({x} {y}) rotate({turn}) scale(1.12)">{h}</g>'


def limb(a, b, ws):
    """A muscled part of an arm: half widths at the start, the thick of the muscle, before the joint and the joint."""
    dx, dy = b[0]-a[0], b[1]-a[1]; n = math.hypot(dx, dy); ux, uy = dx/n, dy/n
    p = lambda t, w: (a[0]+dx*t-uy*w, a[1]+dy*t+ux*w)
    w0, w1, w2, w3 = ws
    return part([p(-.12,w0*.55), p(.05,w0), p(.38,w1), p(.78,w2), p(1,w3), p(1.06,0), p(1,-w3), p(.78,-w2*.95), p(.34,-w1*.92), p(.05,-w0), p(-.12,-w0*.55)])
def along(a, b, t, w): 
    dx, dy = b[0]-a[0], b[1]-a[1]; n = math.hypot(dx, dy); return (a[0]+dx*t-dy/n*w, a[1]+dy*t+dx/n*w)
def arm(s, e, h, side=1):
    up = limb(s, e, (25,23,17,16)) + cut([along(s,e,.2,-15*side), along(s,e,.42,-9*side), along(s,e,.5,2*side)], 2.2) + cut([along(s,e,.55,9*side), along(s,e,.85,7*side)], 2)
    low = limb(e, h, (17,18,12,10)) + cut([along(e,h,.12,4*side), along(e,h,.5,6*side)], 2)
    low += cut([along(e,h,.8,-13), along(e,h,.83,0), along(e,h,.8,13)], 2.6) + cut([along(e,h,.93,-11), along(e,h,.96,0), along(e,h,.93,11)], 2.6)    # a band at the wrist
    return up + low
BLADE = part([(-8,-10),(6,-13),(24,-10),(48,-6),(57,-1),(50,5),(28,9),(10,12),(-8,9)], 4) + part([(4,-8),(14,-19),(25,-23),(28,-18),(20,-11),(14,-5)], 3.4) + cut([(26,1),(50,0)], 1.8) + cut([(27,-5),(46,-3.5)], 1.6)
FIST = part([(-9,-11),(4,-14),(19,-11),(24,1),(19,12),(4,14),(-9,10)], 4) + ''.join(cut([(23-abs(i)*.2,i),(11,i+.5)], 1.8) for i in (-5,1,7)) + cut([(-1,-6),(8,-9),(14,-4)], 1.8)
GRIP = part([(-8,-9),(4,-12),(18,-9),(27,-3),(26,4),(14,10),(2,12),(-8,9)], 4) + cut([(24,-1),(10,-2)], 1.8) + cut([(22,5),(9,4)], 1.8)
def hand(p, deg, kind, flip=1): return f'<g transform="translate({p[0]} {p[1]}) rotate({deg}) scale(1 {flip})">{kind}</g>'

def cloak(): return part([(112,120),(84,138),(66,190),(54,262),(44,342,'c'),(116,342,'c'),(122,240),(128,160)]) + cut([(98,142),(78,220),(66,340)]) + cut([(108,156),(94,240),(86,340)]) + cut([(116,180),(108,260),(104,340)])
def body():
    s = part([(104,238,'c'),(200,238,'c'),(208,290),(216,342,'c'),(92,342,'c'),(98,290)])
    for x, y in ((112,104),(124,120),(137,137),(150,154),(163,170),(176,186),(189,202)): s += cut([(x,250),((x+y)/2,296),(y,340)], 2)
    s += part([(168,108),(196,118),(210,140),(208,176),(196,212),(194,236,'c'),(108,236,'c'),(104,196),(96,152),(104,122),(130,108)])
    s += cut([(204,162),(186,174),(160,164)], 2.4) + cut([(178,178),(174,202),(178,222)], 1.8) + cut([(200,192),(190,194),(182,190)], 1.6) + cut([(197,208),(188,210),(181,207)], 1.6)
    s += cut([(150,112),(132,150),(112,196)], 2.6) + cut([(136,112),(122,142),(108,172)], 2) + cut([(158,118),(146,156),(126,206),(122,232)], 2)
    return s + '<path class="f" stroke-width="3.4" d="M102 230H202V246H102Z"/>' + ''.join(f'<circle class="b" cx="{x}" cy="238" r="2.2"/>' for x in range(110, 200, 9))
NECK = part([(124,82),(158,74),(170,96),(176,118),(152,128),(122,118)]) + cut([(150,92),(158,106),(162,118)], 2)
def head(turn, shut=False):
    h = _logo_head(146, 62, turn, 'look')
    # a straight, low brow and a closed mouth
    extra = cut([(8,-9.5),(20,-9),(31,-4.5)], 4.2) if not shut else ''
    if shut:
        h = re.sub(r'<path class="b" d="M11 -3Q[^>]*/><circle class="e"[^>]*/>', cut([(11,-4),(20,-1.5),(28,-3.5)], 2.8), h)
    return h[:-4] + extra + '</g>'

S, F = (112,140), (192,140)                         # near and far shoulder
DOWN = arm(S, (92,216), (112,284)) + hand((114,291), 80, FIST, -1)
def pose(far, near, h): return cloak() + far + NECK + body() + h + near
POSES = [
 ('Speaking', pose(arm(F, (232,196), (270,152), -1) + hand((274,146), -42, BLADE), DOWN, head(0))),
 ('Look here', pose(arm(F, (240,168), (298,158), -1) + hand((304,157), -6, BLADE), DOWN, head(0))),
 ('Your turn', pose('', arm(F, (222,206), (150,196), -1) + hand((144,195), 186, GRIP) + arm(S, (98,214), (176,190)) + hand((183,188), -16, GRIP), head(2))),
 ('Thinking', pose('', arm(F, (212,212), (134,220), -1) + hand((127,221), 176, GRIP) + arm(S, (142,206), (174,132)) + hand((177,124), -70, FIST), head(7))),
 ('Well done', pose(arm(F, (222,212), (208,282), -1) + hand((206,290), 98, FIST), arm(S, (88,212), (158,176)) + hand((165,172), -22, FIST), head(12, True))),
]


NAMES = {"Speaking": "speak", "Look here": "look", "Your turn": "turn", "Thinking": "think", "Well done": "done"}
WIDE = ("speak", "look")                               # the poses with an arm held out


def build() -> dict[str, str]:
    drawn = {NAMES[name]: art for name, art in POSES}
    js = "// Built by pipeline/atlas.py. The colours come from .logo in style.css.\n"
    js += "const POSES = {\n" + "".join(f"  {name}: {json.dumps(art)},\n" for name, art in drawn.items()) + "};\n"
    js += f"const WIDE = {json.dumps(WIDE)};\n"
    js += """/** Atlas in one of his poses: down to the chest, or the whole figure. Without the pose's name for screen readers: the text beside him says it all. */
export function atlas(pose, whole = false) {
  const width = WIDE.includes(pose) ? 330 : 206;
  return `<svg class="logo atlas" aria-hidden="true" viewBox="${whole ? `36 0 ${width} 340` : `40 2 ${width} 214`}" xmlns="http://www.w3.org/2000/svg">${POSES[pose]}</svg>`;
}
"""
    return {"atlas.js": js}


if __name__ == "__main__":
    for name, text in build().items():
        (WEB / name).write_text(text, "utf-8", newline="\n")
