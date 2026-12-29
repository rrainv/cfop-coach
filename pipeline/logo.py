"""The Cubing Atlas logo: Atlas on one knee, holding up a cube, in the manner of Greek vase painting.

    python -m pipeline.logo          writes web/logo.js and web/icon.svg
    python -m pipeline.logo --ico    also draws web/icon.ico, with Microsoft Edge (Windows)

The figure is drawn here from outlines, as a flat shape with cut lines. The page colours it: --logo-f is the figure and
--logo-g the ground, so it is light on dark in one theme and dark on light in the other."""
from __future__ import annotations

import re
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")


def smooth(p,closed=True,t=.5):
    """Catmull-Rom through points; a third item 'c' makes a sharp corner."""
    n=len(p);P=[(q[0],q[1]) for q in p];K=[len(q)>2 for q in p]
    d=f"M{P[0][0]:.1f} {P[0][1]:.1f}"
    for i in range(n if closed else n-1):
        a,b=P[i],P[(i+1)%n]
        pa=P[i-1] if (closed or i) else a; nb=P[(i+2)%n] if (closed or i+2<n) else b
        c1=a if K[i] else (a[0]+(b[0]-pa[0])*t/3,a[1]+(b[1]-pa[1])*t/3)
        c2=b if K[(i+1)%n] else (b[0]-(nb[0]-a[0])*t/3,b[1]-(nb[1]-a[1])*t/3)
        d+=f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {b[0]:.1f} {b[1]:.1f}"
    return d+("Z" if closed else "")
def part(p,g=5): return f'<path class="f" stroke-width="{g}" d="{smooth(p,t=.62)}"/>'
def cut(p,w=2): return f'<path class="i" stroke-width="{w}" d="{smooth(p,False,.5)}"/>'
def cube():
    A=(205,115);u=(87,-50);v=(-87,-50);w=(0,100);o=''
    def face(o0,a,b,cl):
        s=''
        for i in range(3):
            for j in range(3):
                m=.045;q=[]
                for x,y in((i+m*1.5,j+m*1.5),(i+1-m*1.5,j+m*1.5),(i+1-m*1.5,j+1-m*1.5),(i+m*1.5,j+1-m*1.5)):
                    q.append(f"{o0[0]+(a[0]*x+b[0]*y)/3:.1f} {o0[1]+(a[1]*x+b[1]*y)/3:.1f}")
                s+=f'<path class="{cl}" d="M{"L".join(q)}Z"/>'
        return s
    hexa='M205 11L296 63V167L205 219L114 167V63Z'
    return f'<path class="body" d="{hexa}"/>'+face(A,u,v,'cy')+face(A,v,w,'cl')+face(A,u,w,'cr')
def meander(x0,x1,y,s=5):
    o='';x=x0
    while x+6*s<=x1+.1:
        o+=f"M{x} {y+4*s}V{y}H{x+4*s}V{y+3*s}H{x+2*s}V{y+2*s}"+f"M{x+4*s} {y}M{x} {y+4*s}H{x-0}"+f"M{x+0} {y+4*s}"
        o+=f"M{x+4*s} {y+3*s}M{x} {y+4*s}H{x+6*s}"
        x+=6*s
    return f'<path class="m" d="{o}"/>'
def figure():
    s=''
    # cloak down the back
    s+=part([(172,246),(142,262),(112,300),(96,360),(82,424,'c'),(98,416,'c'),(104,430,'c'),(120,418,'c'),(128,428,'c'),(150,400,'c'),(168,330)])
    for a in([(150,256),(122,320),(98,412)],[(160,262),(136,330),(119,414)]): s+=cut(a)
    # far arm
    s+=part([(226,240),(262,244),(300,243),(322,247),(331,260),(322,275),(300,279),(280,277),(238,274)])
    s+=part([(306,272),(300,244),(298,210),(292,178),(308,172),(318,196),(329,232),(332,258),(324,274),(312,278)])
    # far leg, planted
    s+=part([(170,328),(230,320),(282,322),(303,334),(307,352),(300,374),(298,404),(292,436),(290,456),(304,466),(328,474),(340,482),(338,489,'c'),(262,489,'c'),(257,476),(267,456),(262,434),(250,410),(252,386),(238,382),(200,392),(170,392)])
    s+=cut([(286,336),(294,346),(290,360)])+cut([(276,392),(280,416),(276,444)])+cut([(322,482),(328,478)])+cut([(312,482),(318,476)])
    # near leg, kneeling
    s+=part([(140,345),(200,340),(224,384),(234,426),(235,462),(226,482),(206,489),(166,485),(128,476),(112,478),(112,489,'c'),(82,489),(70,476),(64,450),(74,436),(96,443),(130,434),(164,424),(176,412),(150,392)])
    s+=cut([(214,446),(222,458),(216,472)])+cut([(176,412),(190,428),(194,446)])+cut([(100,452),(130,456),(168,450)])+cut([(84,488),(88,480)])+cut([(95,488),(98,481)])
    # tunic
    s+=part([(150,322,'c'),(216,320,'c'),(246,330),(268,350),(270,392,'c'),(256,386,'c'),(250,398,'c'),(236,390,'c'),(228,406,'c'),(212,396,'c'),(202,412,'c'),(186,400,'c'),(174,414,'c'),(158,402,'c'),(144,412,'c'),(132,398,'c'),(134,358)])
    for x,a,b in((158,140,398),(166,158,400),(174,172,410),(182,186,398),(190,202,408),(198,214,394),(206,234,388),(212,250,384)):
        s+=cut([(x,328),((x+a)/2+2,362),(a,b-4)],1.8)
    s+=part([(214,232),(236,252),(243,276),(236,302),(218,324,'c'),(148,324,'c'),(140,292),(148,256),(170,230)])
    s+=cut([(232,268),(214,276),(200,268)])+cut([(206,300),(200,312),(204,322)],1.6)
    for x in(160,170,180): s+=cut([(x+12,262),(x+2,292),(x,316)],1.6)
    s+='<path class="f" stroke-width="3" d="M146 316H222V329H146Z"/>'+''.join(f'<circle class="b" cx="{x}" cy="322.500" r="2"/>' for x in range(153,220,8))
    # neck
    s+=part([(196,222),(222,214),(246,236),(238,262),(212,258)])
    # head
    h=part([(-30,-20),(-14,-38),(8,-41),(25,-30),(38,-3,'c'),(28,1,'c'),(32,7),(27,11),(32,16),(30,22),(41,48,'c'),(18,44),(2,30),(-10,26),(-20,46),(-38,42),(-42,14),(-38,-6)],4)
    h+=cut([(-34,-14),(-8,-20),(26,-26)],2)+cut([(-33,-9),(-8,-15),(28,-21)],2)
    h+=''.join(f'<circle class="i" cx="{x}" cy="{y}" r="3" stroke-width="1.7"/>' for x,y in((22,-14),(15,-12.5),(8,-11),(1,-9.500),(-6,-8)))
    h+='<path class="b" d="M12 -3Q20 -9 28 -4Q20 1 12 -3Z"/><circle class="e" cx="20.500" cy="-4" r="2.200"/>'+cut([(10,-9.500),(19,-13),(28,-9)],0)
    h+=cut([(24,12),(14,10),(6,2),(2,-6)],2)+cut([(30,11),(24,11)],1.8)+cut([(24,15),(28,30),(37,44)],1.6)+cut([(17,14),(20,30),(27,43)],1.6)+cut([(10,10),(11,26),(18,39)],1.6)+cut([(4,4),(3,18),(8,31)],1.6)
    h+=cut([(-4,2),(-9,-3),(-13,3),(-9,10),(-5,8)],2)
    for x in(-18,-25,-32): h+=cut([(x,-4),(x-4,10),(x+2,24),(x-2,40)],1.6)
    for x,y in((-14,-36),(-3,-39),(9,-39)): h+=cut([(x,y),(x+2,-28),(x+3,-22)],1.5)
    s+=f'<g transform="translate(246 246) rotate(20)">{h}</g>'
    # near arm
    s+=part([(202,240),(182,228),(150,232),(112,241),(88,247),(78,261),(86,277),(106,282),(130,282),(172,282),(198,266)])
    s+=cut([(186,236),(172,250),(176,270)])+cut([(120,262),(142,268),(160,260)])
    s+=part([(80,262),(80,234),(90,200),(98,176),(114,178),(116,204),(120,236),(114,262),(102,277),(86,276)])
    s+=cut([(98,196),(98,222),(94,244)])
    return s
def hands():
    s=part([(97,180),(93,160),(100,144),(112,140),(122,152),(120,170),(114,182)],4)
    for i,(x,y) in enumerate(((104,140),(108,150),(109,160),(107,170))): s+=f'<path class="o" stroke-width="13" d="M{x} {y}q16 -2 30 6"/><path class="s" stroke-width="8" d="M{x} {y}q16 -2 30 6"/>'
    s+=part([(293,182),(290,166),(296,146),(306,142),(316,158),(311,180)],4)
    for x,y in((306,142),(303,152),(302,162),(303,172)): s+=f'<path class="o" stroke-width="13" d="M{x} {y}q-14 -2 -27 6"/><path class="s" stroke-width="8" d="M{x} {y}q-14 -2 -27 6"/>'
    return s
def svg(key=True):
    return f'<svg viewBox="{"50 0 310 526" if key else "50 0 310 500"}" xmlns="http://www.w3.org/2000/svg">'+figure()+cube()+hands()+('<path class="m" d="M54 494H356"/>'+meander(55,356,502,5) if key else '')+'</svg>'
def small():
    f=re.sub(r'<(path|circle) class="(i|b|e)"[^>]*/>','',figure())
    A=(205,115);p='M205 13L294 64V166L205 217L116 166V64Z'
    c=f'<path class="body" d="{p}"/><path class="cy" d="M205 22L284 67L205 112L126 67Z"/><path class="cl" d="M122 77L200 122V205L122 160Z"/><path class="cr" d="M288 77L210 122V205L288 160Z"/>'
    return '<svg viewBox="60 6 290 290" xmlns="http://www.w3.org/2000/svg">'+f+c+hands()+'</svg>'

STYLE = {"f": "fill:var(--logo-f);stroke:var(--logo-g);stroke-linejoin:round", "i": "fill:none;stroke:var(--logo-g);stroke-linecap:round",
         "b": "fill:var(--logo-g)", "e": "fill:var(--logo-f)", "o": "fill:none;stroke:var(--logo-g);stroke-linecap:round",
         "s": "fill:none;stroke:var(--logo-f);stroke-linecap:round", "m": "fill:none;stroke:var(--logo-f);stroke-width:2.5",
         "body": "fill:#161412;stroke:var(--logo-g);stroke-width:4", "cy": "fill:#f2c31a", "cl": "fill:#2fa857", "cr": "fill:#ea8424"}


def css(scope: str) -> str:
    return "".join(f"{scope} .{k}{{{v}}}" for k, v in STYLE.items())


def icon(mark: bool) -> str:
    """The app icon: on a dark tile, so it stands out on any taskbar. The small one is the close-up without fine lines."""
    art = small() if mark else svg(False)
    box = 'x="3" y="3" width="58" height="58"' if mark else 'x="4" y="4" width="56" height="56"'
    colours = "svg{--logo-f:#e9dfcf;--logo-g:#1b1b1d}"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>{colours}{css("svg")}</style>'
            f'<rect width="64" height="64" rx="13" fill="#1b1b1d"/>{art.replace("<svg", "<svg " + box, 1)}</svg>')


def ico(target: Path, edge: Path = EDGE) -> None:
    def draw(size: int) -> tuple[int, bytes]:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            page, shot = Path(tmp) / "icon.html", Path(tmp) / "icon.png"
            page.write_text(f"<style>*{{margin:0}}svg{{display:block}}body>svg{{width:{size}px;height:{size}px}}</style>{icon(size < 64)}", "utf-8")
            subprocess.run([str(edge), "--headless", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", f"--user-data-dir={tmp}/profile",
                            f"--window-size={size},{size}", f"--screenshot={shot}", page.as_uri()], check=True, capture_output=True, timeout=60)
            return size, shot.read_bytes()

    with ThreadPoolExecutor(4) as pool:
        pngs = list(pool.map(draw, (16, 20, 24, 32, 48, 64, 128, 256)))
    head, body, at = struct.pack("<HHH", 0, 1, len(pngs)), b"", 6 + 16 * len(pngs)
    for size, data in pngs:
        assert struct.unpack(">II", data[16:24]) == (size, size), f"Edge drew {struct.unpack('>II', data[16:24])} instead of {size}"
        head += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), at + len(body))
        body += data
    target.write_bytes(head + body)


def build() -> dict[str, str]:
    art = {"FIGURE": svg(False), "PLATE": svg(True), "MARK": small()}
    js = "// Built by pipeline/logo.py. The colours come from .logo in style.css.\n"
    js += "".join(f"export const {k} = `{v.replace('<svg', '<svg class=' + chr(34) + 'logo' + chr(34) + ' aria-hidden=' + chr(34) + 'true' + chr(34), 1)}`;\n" for k, v in art.items())
    return {"logo.js": js, "icon.svg": icon(True) + "\n"}


if __name__ == "__main__":
    for name, text in build().items():
        (WEB / name).write_text(text, "utf-8", newline="\n")
    if "--ico" in sys.argv:
        ico(WEB / "icon.ico")
