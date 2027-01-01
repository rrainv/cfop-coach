"""What keeps the long lists quick: pictures with fewer parts, dropdowns that are drawn as buttons, ready-made answers.
And the list you put in order by dragging."""
import json, re, shutil, subprocess
from pathlib import Path

import pytest

from app import fast

ROOT = Path(__file__).resolve().parent.parent
needs_node = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def node(code):
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", f"const web = process.argv[1] + '/'; {code}", (ROOT / "web").as_uri()],
                       capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr + r.stdout
    return json.loads(r.stdout.strip().splitlines()[-1])


@needs_node
def test_a_lean_picture_has_every_shape_in_its_colour():
    got = node("""const { lean } = await import(web + 'lean.js'), v = await import(web + 'svg.js');
      const count = s => { const n = {}; const add = (k, x) => { n[k] = (n[k] || 0) + x; };
        for (const m of s.matchAll(/<(rect|polygon|path)\\s([^>]*)>/g)) { const fill = m[2].match(/fill="([^"]*)"/)[1]; add(fill, m[1] === 'path' ? m[2].match(/ d="([^"]*)"|^d="([^"]*)"/).slice(1).find(Boolean).split('Z').length - 1 : 1); } return n; };
      const out = [v.ollSvg('110111010001001010100', 92), v.ollSvg('110111010001001010100', 92, '2sided'), v.viewSvg('YYYYYYYYYGGGRRRBBBOOOGGGWWW', 92)].map(s => ({ before: count(s), after: count(lean(s)), parts: [s, lean(s)].map(x => (x.match(/<(rect|polygon|path)/g)).length), text: [s, lean(s)].map(x => (x.match(/<text/g) || []).length) }));
      console.log(JSON.stringify(out));""")
    for x in got:
        assert x["before"] == x["after"] and x["parts"][1] < x["parts"][0] / 2 and x["text"][0] == x["text"][1]


@needs_node
def test_shapes_do_not_move_past_a_label_or_change_an_unknown_one():
    got = node("""const { lean } = await import(web + 'lean.js');
      const r = (x, f) => `<rect x="${x}" y="0" width="4" height="4" fill="${f}"/>`;
      console.log(JSON.stringify([lean(r(0, 'a') + r(5, 'a') + '<text>F</text>' + r(9, 'a')), lean('<circle r="2"/>' + r(0, 'a')), lean('<rect x="1" y="1" width="50%" height="4" fill="a"/>' + r(0, 'a'))]));""")
    assert re.fullmatch(r'<path d="M0 0h4v4h-4v-4ZM5 0h4v4h-4v-4Z" fill="a"/><text>F</text><rect x="9".*', got[0]), got[0]
    assert "<rect" in got[1] and got[2].count("<rect") == 2


@needs_node
def test_a_lean_picture_keeps_what_lies_in_front():
    got = node("""const { lean } = await import(web + 'lean.js'), r = (x, f, w = 4) => `<rect x="${x}" y="0" width="${w}" height="4" fill="${f}"/>`;
      console.log(JSON.stringify([r(0, 'a') + r(2, 'b') + r(3, 'a'), r(0, 'a') + r(4, 'b') + r(8, 'a')].map(s => [...lean(s).matchAll(/fill="(.)"/g)].map(m => m[1]).join(''))));""")
    assert got == ["aba", "ab"]


@needs_node
def test_square_1_pictures_stay_the_same():
    """The pieces lie over each other there. The colour on top is compared at many points, in every tenth picture."""
    got = node("""const { lean } = await import(web + 'lean.js'), m = await import(web + 'sq3d.js'), fs = await import('fs'), num = t => t.split(/[^\\d.-]+/).filter(Boolean).map(Number);
      const pairs = n => n.flatMap((v, i) => i % 2 ? [] : [[v, n[i + 1]]]);
      const shapes = s => [...s.matchAll(/<(polygon|path)\\s([^>]*)>/g)].map(x => { const a = k => x[2].match(new RegExp(`(?:^|\\\\s)${k}="([^"]*)"`))?.[1]; return { fill: a('fill'), polys: x[1] === 'polygon' ? [pairs(num(a('points')))] : a('d').split('Z').filter(Boolean).map(d => pairs(num(d))) }; });
      const inside = (p, x, y) => { let w = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) w = !w; return w; };
      const top = (list, x, y) => list.reduce((c, s) => s.polys.some(p => inside(p, x, y)) ? s.fill : c, null);
      const cases = JSON.parse(fs.readFileSync(new URL('../data/sq_cases.json', web))).cases.filter((c, i) => i % 10 === 0 || c.id === 'cs-149'); let points = 0, wrong = 0, before = 0, after = 0;
      for (const c of cases) { const s = m.sqPic(m.apply(m.solved(), c.setup), 92, '3d'), a = shapes(s), b = shapes(lean(s)); before += a.length; after += b.length;
        for (let x = .5; x < 100; x += 2) for (let y = .5; y < 100; y += 2) { const p = top(a, x, y); if (p) points++; if (p !== top(b, x, y)) wrong++; } }
      console.log(JSON.stringify([points, wrong, before, after]));""")
    assert got[0] > 10000 and got[1] == 0 and got[3] < got[2], got


@needs_node
def test_a_dragged_row_lands_where_its_middle_is():
    got = node("""globalThis.matchMedia = () => ({ matches: false }); const { landing, moveTo } = await import(web + 'drag-list.js');
      const tops = [0, 36, 72, 108], h = [30, 30, 30, 30], at = (from, by) => landing(tops, h, from, by);
      console.log(JSON.stringify([at(1, 0), at(1, 10), at(1, 40), at(1, 500), at(2, -40), at(2, -500), moveTo(['a', 'b', 'c'], 0, 2), moveTo(['a', 'b', 'c'], 2, 1)]));""")
    assert got == [1, 1, 2, 3, 1, 0, ["b", "c", "a"], ["a", "c", "b"]]


@needs_node
def test_the_light_dropdown_shows_the_choice_and_escapes_names():
    got = node("""const { pickHtml, setList } = await import(web + 'pick.js'); setList('k', [['a', 'First'], [1, 'Second']]);
      console.log(JSON.stringify([pickHtml('k', 1, 'Status of "x" <b>', 'data-act="status"'), pickHtml('k', 'zz', 'n', '')]));""")
    assert ">Second</button>" in got[0] and 'data-act="status"' in got[0] and "&quot;x&quot; &lt;b" in got[0]
    assert "></button>" in got[1]


@needs_node
def test_the_light_dropdown_leaves_other_buttons_alone():
    """Tiles in "It came out wrong", word suggestions and the inspection trainer have a data-pick of their own. Their clicks must arrive."""
    got = node("""const on = {}; globalThis.document = { addEventListener: (n, fn) => { on[n] = fn; } }; await import(web + 'pick.js');
      const asked = []; let stopped = 0;
      const e = { target: { closest: s => { asked.push(s); return null; } }, stopPropagation: () => stopped++ };
      for (const n of ['pointerover', 'focusin', 'click']) on[n](e);
      console.log(JSON.stringify([asked, stopped])); process.exit(0);""")
    assert got == [["button.asselect[data-pick]"] * 3, 0]


def test_no_list_writes_a_real_dropdown_for_each_row():
    for f in ("browse", "event-lib", "bld-lib", "fmc-lib", "bigbld-lib", "plan"):
        assert not re.search(r"<select data-(act|to)", (ROOT / "web" / f"{f}.js").read_text("utf-8")), f


def test_a_kept_answer_is_made_again_only_when_its_key_changes():
    made = []
    make = lambda: made.append(1) or {"ü": [1, None, True]}
    a, b, c = fast.answer("test", make, 1), fast.answer("test", make, 1), fast.answer("test", make, 2)
    assert a.body == b.body == c.body == '{"ü":[1,null,true]}'.encode() and len(made) == 2


def test_the_sticker_buttons_in_settings_keep_their_size():
    """The colour neutrality course has a small square of the same name. Each names its own element, so neither changes the other."""
    css = (ROOT / "web" / "style.css").read_text("utf-8")
    assert "button.swatch{width:30px;height:30px" in css and not re.search(r"(?<![\w#-])\.swatch\s*\{", css.replace("button.swatch", "").replace("i.swatch", ""))


def test_the_length_of_an_answer_does_not_give_it_away():
    """The right answer comes first in the files. It used to be the longest of all in 60 % of the questions."""
    one = r"""(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")"""
    rows, longest, by_chance = 0, 0, 0
    for path in sorted((ROOT / "web").glob("*-course*.js")):
        for m in re.finditer(rf"\[\s*({one}),\s*\[((?:\s*{one}\s*,?)+)\]\s*,\s*{one}", path.read_text("utf-8")):
            n = [len(x) - 2 for x in re.findall(one, m[2])]
            if len(n) < 2 or not m[1][:-1].endswith("?"):
                continue
            rows += 1; longest += n[0] > max(n[1:]); by_chance += 1 / len(n)
            assert n[0] <= 1.3 * max(n[1:]) + 20, (path.name, m[0][:200])
    assert rows > 600 and longest / rows < .45, (rows, longest, by_chance)
