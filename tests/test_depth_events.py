"""The short version, the reasons and the pictures of the lessons of every other event (web/depth-*-text.js)."""
import re

import pytest

from tests.test_depth import PAGE, words
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

FILES = {"two": "depth-two-text.js", "pyra": "depth-pyra-text.js", "skewb": "depth-skewb-text.js", "oh": "depth-oh-text.js", "roux": "depth-roux-text.js", "fmc": "depth-fmc-text.js", "four": "depth-big-text.js", "five": "depth-big-text.js", "six": "depth-big-text.js", "seven": "depth-big-text.js", "fourbld": "depth-bigbld-text.js", "fivebld": "depth-bigbld-text.js", "mega": "depth-mega-text.js", "sq": "depth-sq-text.js", "fto": "depth-fto-text.js"}                                                      # event: its file


@pytest.fixture(scope="module")
def all_():
    return node(PAGE + """await import(web.replace(/web$/, 'tests') + '/page_stub.mjs'); const f = await import(web + '/lesson-figs.js'), Z = await import(web + '/fig-puzzles.js'), L = await import(web + '/lang.js');
        const fs = await import('node:fs'), url = await import('node:url'); L.useWords(JSON.parse(fs.readFileSync(url.fileURLToPath(web + '/lang/ru.json'), 'utf8')));
        const LESSONS = { big: async e => (await import(web + '/big-text.js')).LESSONS[e], bb: async e => (await import(web + '/bigbld-text.js')).LESSONS[e] };
        const taught = e => ['four', 'five', 'six', 'seven'].includes(e) ? LESSONS.big(e) : /bld$/.test(e) ? LESSONS.bb(e) : import(`${web}/${e}-text.js`).then(m => m.LESSONS);
        const out = { depth: {}, lessons: {}, figs: [], english: [] }, KINDS = ['wait', 'eye', 'go', 'a', 'b', 'none'];
        for (const [event, file] of Object.entries(data)) {
          const D = Object.assign({}, ...Object.values(await import(`${web}/${file}`)).filter(x => typeof x === 'object')); out.lessons[event] = (await taught(event)).map(l => [l.id, l.text.length]);
          for (const [k, v] of Object.entries(D)) { if (k.split(':')[0] !== event) continue; out.depth[k] = v;
            for (const [where, l] of [['thumb', [v.thumb]], ...Object.values(v.figs || {}).map(x => ['steps', x]), ...v.why.filter(y => y.f).map(y => ['why', y.f])]) for (const x of l) {
              const seen = x.z ? (await Z.figState(x)).seen : x.s === undefined ? f.figsHtml([x]).length : f.stickersOf(x).filter(s => s[2] !== 'X').length; out.figs.push([k, where, x, seen]); }
            const see = s => { const r = L.t(s), m = (r.replace(/(Corners|Edges) \d|Corner move/g, '').match(/[a-z]{3,}/gi) || []).filter(x => !/^(perm|sune|anti|cll|oll|pll|tcll|ortega|niklas|dnf|dbr|dbl|cmll|cfop|roux|dfr|uf|eolr|kite|barrel|adj|opp|yau|hoya|ll|skewb|pyraminx|peanut|sexy|sledge|hedge|sledgehammer|good|niky|lefty|righty|bars|flip)$/i.test(x)); if (m.length) out.english.push(`${k}: ${s} => ${r}`); };
            const walk = (x, key) => typeof x === 'string' ? ['s', 'p', 'g', 'z', 'ring', 'mid', 'face'].includes(key) || KINDS.includes(x) || see(x) : x && typeof x === 'object' && Object.entries(x).forEach(([a, b]) => walk(b, Array.isArray(x) ? '' : a));
            walk(v.figs, ''); v.why.forEach(y => y.f && walk(y.f, '')); } }
        console.log(JSON.stringify({ ...out, glyphs: Object.keys(f.GLYPHS) })); process.exit(0)""", FILES)


def test_every_lesson_has_three_depths_and_a_picture(all_):
    for event, lessons in all_["lessons"].items():
        assert sorted(k for k in all_["depth"] if k.startswith(f"{event}:")) == sorted(f"{event}:{i}" for i, _ in lessons)
        for i, n in lessons:
            d = all_["depth"][f"{event}:{i}"]
            assert d["thumb"] and 2 <= len(d["short"]) <= 4 and len(d["why"]) >= 2 and 0 <= d["level"] <= 4, i
            assert sum(len(x.split()) for x in d["short"]) < 75, i
            assert d["figs"] and all(int(k) < n for k in d["figs"]), i                       # each picture stands beside a part that is there
    assert not re.search("[\u2013\u2014!]", " ".join(words([[d["short"], d["why"]] for d in all_["depth"].values()])))


def test_every_picture_shows_something(all_):
    for lesson, where, f, seen in all_["figs"]:
        assert seen, (lesson, where, f)
        assert not isinstance(f, dict) or "g" not in f or f["g"] in all_["glyphs"], f


def test_captions_are_short(all_):
    for lesson, _, f, _n in all_["figs"]:
        if isinstance(f, dict) and f.get("w"):
            assert len(f["w"]) < 62 and not f["w"].endswith("."), (lesson, f["w"])


def test_no_caption_stays_english(all_):
    assert all_["english"] == []
