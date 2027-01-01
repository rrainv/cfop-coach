"""The ladder of levels: the same shape for every event, limits in order, and links that lead somewhere."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from pipeline import big_cases as bc
from pipeline import big_tasks as bt

WEB = Path(__file__).parent.parent / "web"
read = lambda name: (WEB / name).read_text("utf-8")
node = shutil.which("node")


TIMELESS = ("fourbld", "fivebld")                  # no limits: their levels go by what you can do


def bigbld_lessons():
    four, five = re.split(r"const FIVE = ", read("bigbld-text.js"))
    return {"fourbld": set(re.findall(r"\{ id: '([\w-]+)'", four)), "fivebld": set(re.findall(r"\{ id: '([\w-]+)'", five))}


def big_lessons():
    """The lessons of the 4x4 to 7x7 are in one file, one list after the other."""
    parts = re.split(r"const (?:FIVE|SIX|SEVEN) = ", read("big-text.js"))
    return {e: set(re.findall(r"\{ id: '([\w-]+)'", p)) for e, p in zip(bc.EVENTS, parts)}


@pytest.fixture(scope="module")
def ladder():
    if not node:
        pytest.skip("node is not installed")
    code = """const m = await import(process.argv[1]); const L = m.LADDER;
      console.log(JSON.stringify({ L, names: m.LEVELS, at: Object.fromEntries(Object.keys(L).map(e => [e, ['', '0', ...L[e].limits.flatMap(x => [x + .01, x, x - .01])].map(v => m.levelFor(e, v))])),
        ranges: Object.fromEntries(Object.keys(L).map(e => [e, [0, 1, 2, 3, 4].map(i => m.rangeOf(e, i))])) }));"""
    r = subprocess.run([node, "--input-type=module", "-e", code, (WEB / "level-text.js").as_uri()], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_every_event_has_the_same_five_levels(ladder):
    assert len(ladder["names"]) == 5 and set(ladder["L"]) == {"333", "oh", "two", "four", "five", "six", "seven", "pyra", "skewb", "mega", "sq", "fto", "bld", "fmc", "roux", "fourbld", "fivebld"}
    for e, l in ladder["L"].items():
        assert len(l["levels"]) == 5 and l["limits"] == sorted(l["limits"], reverse=True) and len(l["limits"]) == (0 if e in TIMELESS else 3)
        assert ladder["at"][e] == ([-1, -1] if e in TIMELESS else [-1, -1, 1, 1, 2, 2, 2, 3, 3, 3, 4])
        assert all(x["goal"] and x["work"] for x in l["levels"])


def test_ranges_are_readable(ladder):
    assert ladder["ranges"]["333"] == ["Not solved alone yet", "Slower than 30 seconds", "16 to 30 seconds", "9 to 16 seconds", "Under 9 seconds"]
    assert ladder["ranges"]["bld"][1:] == ["Slower than 2:30", "1:20 to 2:30", "25 seconds to 1:20", "Under 25 seconds"]
    assert ladder["ranges"]["four"][1:] == ["Slower than 1:02", "49 seconds to 1:02", "33 to 49 seconds", "Under 33 seconds"]
    assert ladder["ranges"]["fmc"][1:3] == ["More than 42 moves", "35 to 42 moves"]


def test_roux_has_the_times_of_the_3x3_and_big_blindfolded_has_none(ladder):
    l = ladder["L"]
    assert l["roux"]["limits"] == l["333"]["limits"] and ladder["ranges"]["roux"] == ladder["ranges"]["333"]
    assert "do not record which method" in l["roux"]["note"]
    for e in TIMELESS:
        assert "no time limits yet" in l[e]["note"] and ladder["ranges"][e] == [""] * 5 and l[e]["timer"] is None
        assert not re.search(r"\d+ (seconds|minutes)", json.dumps(l[e]))


def test_every_link_leads_to_a_page_that_exists(ladder):
    ids = lambda name: set(re.findall(r"\{ id: '([\w-]+)'", read(name)))
    lessons = {"oh": ids("oh-text.js"), "two": ids("two-text.js"), "pyra": ids("pyra-text.js"), "skewb": ids("skewb-text.js"), "mega": ids("mega-text.js"), "sq": ids("sq-text.js"), "fto": ids("fto-text.js"), "bld": ids("bld-text.js"), "fmc": ids("fmc-text.js"), **big_lessons(), **bigbld_lessons(), "roux": ids("roux-text.js")}
    menu = {(t, s) for t, s in re.findall(r'data-tab="(\w+)"(?: data-sub="(\w+)")?', read("index.html"))} | {(t, "") for t in ("oll", "pll", "f2l", "sets", "learn")}      # parts of the 3x3 library and practice
    more = {("oh", "practice:two"), ("oh", "practice:name"), ("fmc", "practice:block"), ("fmc", "practice:count"), ("mega", "practice:star"), ("bld", "algs:letters"), ("bld", "algs:corner"), ("bld", "library:edge"), ("bld", "train"), ("bld", "timed"), ("two", "practice:bars"), ("two", "practice:name"), ("two", "practice:side")} | {("pyra", f"practice:{k}") for k in ("alg", "layer", "v", "next", "turn")} | {("skewb", f"practice:{k}") for k in ("alg", "layer", "name", "next")} | {("mega", "practice:pair"), ("mega", "practice:name"), ("sq", "practice:shape"), ("sq", "practice:name"), ("sq", "library:cp"), ("sq", "library:par")} | {("fto", a) for a in ("practice:centre", "practice:triple", "practice:finish", "practice:name", "library:tri", "library:centre3")}
    more |= {(e, f"practice:{k}") for e, ks in bt.KINDS.items() for k in (*ks, "alg", "name")} | {("four", "library:centres")}
    more |= {("roux", a) for a in ("plan", "lookup", "practice:fb", "practice:sb", "practice:eo")} | {("sets", "pack:cmll"), ("sets", "pack:eo4a")}
    more |= {(e, f"practice:{k}") for e in TIMELESS for k in ("trace", "hold", "recall", "solve", "full") if (e, k) != ("fivebld", "hold")}
    for l in ladder["L"].values():
        for what, why, button, tab, *arg in (w for x in l["levels"] for w in x["work"]):
            arg = arg[0] if arg else ""
            if arg.startswith("lesson:"):
                assert arg[7:] in lessons[tab], arg
            elif tab == "lessons":
                assert arg == "route" or arg[6:] in ids("route-text.js") | ids("guide-text.js") | set(re.findall(r"ex\('([\w-]+)'", read("example-text.js"))), arg
            else:
                assert (tab, arg) in menu | more, (tab, arg)
            assert what and why.endswith(".") and button


def test_every_start_leads_to_a_lesson():
    text = read("events.js")
    for event, ids in big_lessons().items():
        by_level = re.search(rf"BY_LEVEL = .*?{event}: \[(.*?)\]", text).group(1)
        starts = re.search(rf"^  {event}: \{{ name.*?\]\] \}},$", text, re.M | re.S).group(0)
        assert set(re.findall(r"'([\w-]+)'", by_level)) <= ids
        assert set(re.findall(r"', '([\w-]+)', \[", starts)) <= ids
        assert set(re.findall(r"'([\w-]+)'", " ".join(re.findall(r", \[('.*?)\]\]", starts)))) <= set(bc.by_id(event))
    for event, name in (("oh", "oh-text.js"), ("two", "two-text.js"), ("pyra", "pyra-text.js"), ("skewb", "skewb-text.js"), ("mega", "mega-text.js"), ("sq", "sq-text.js"), ("fto", "fto-text.js"), ("bld", "bld-text.js"), ("fmc", "fmc-text.js")):
        ids = set(re.findall(r"\{ id: '([\w-]+)'", read(name)))
        by_level = re.search(rf"BY_LEVEL = .*?{event}: \[(.*?)\]", text).group(1)
        assert set(re.findall(r"'([\w-]+)'", by_level)) <= ids


def test_the_words_keep_to_the_apps_style():
    for name in ("level-text.js", "levels.js", "roux-plan.js", "events.js", "event-plan.js", "bld-lib.js", "bld-data.js", "bld-plan.js", "bld-algs.js", "bld-text.js", "bld-course.js", "fmc.js", "fmc-text.js", "fmc-lib.js", "fmc-data.js", "fmc-plan.js", "fmc-practice.js", "fmc-finder.js", "fmc-show.js", "welcome.js"):
        assert not re.search("[\u2013\u2014]", read(name)), name


def test_the_level_comes_from_the_timer_until_you_type_an_average():
    from tests.test_player import node
    shown = node("""const { El, wait } = await import(web + '/../tests/page_stub.mjs'); let slow = 0; process.removeAllListeners('unhandledRejection'); process.on('unhandledRejection', () => {});          // the rest of the app gets no usable answers here
      document.querySelector('.tstage[open]').dataset.level = '0'; Object.assign(document.documentElement.style, { setProperty() {}, removeProperty() {} });
      globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; } };
      const solve = i => ({ id: i, ts: `2027-01-0${i}`, penalty: i > 2 ? 'DNF' : '', time_ms: 9e5 });
      globalThis.fetch = async u => { await wait(slow); return { ok: true, status: 200, headers: { get: () => null }, json: async () => u.includes('/sessions') ? { sessions: [{ name: 'main', count: 5 }] } : { solves: u.includes('event=3x3') ? Array.from({ length: 12 }, (_, i) => ({ id: i, ts: `2027-01-01T10:${10 + i}`, penalty: '', time_ms: 23420 })) : [1, 2, 3, 4, 5].map(solve) } }; };
      const { renderLevels } = await import(web + '/levels.js'), { store } = await import(web + '/store.js'), view = document.querySelector('#view'), out = [];
      const look = async (event, ms, rest) => { slow = ms; let n = 0; view.onset = () => { n++; }; renderLevels(event); await wait(rest); const h = view.innerHTML; out.push([+h.match(/<details class="tstage" open data-level="(\\d)"/)?.[1], h.includes(', you are here'), h.includes('Nothing typed yet'), n]); };
      await look('333', 0, 60); await look('333', 450, 1300); await look('fourbld', 0, 60); store.setItem('avg:333', '45'); document.querySelector('.tstage[open]').dataset.level = '1'; await look('333', 0, 60);
      store.removeItem('avg:333'); document.querySelector('.tstage[open]').dataset.level = '0'; slow = 450; renderLevels('333'); await wait(420); document.querySelector('.tstage[open]').dataset.level = '4'; await wait(900);          // you opened another level before the timer answered
      out.push(+view.innerHTML.match(/open data-level="(\\d)"/)[1]);
      console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert shown == [[2, True, False, 1], [2, True, False, 2], [3, True, False, 1], [1, True, False, 2], 4], shown


def test_the_first_lesson_follows_the_timer_once_and_then_stays():
    from tests.test_player import node
    got = node("""await import(web + '/../tests/page_stub.mjs'); let ms = 23420, asked = 0;
      process.removeAllListeners('unhandledRejection'); process.on('unhandledRejection', () => {});
      globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; } };
      globalThis.fetch = async u => { if (String(u).includes('/sessions?event=2x2')) asked++; return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ sessions: ms ? [{ name: 'cs:2x2', count: 12 }] : [], solves: Array.from({ length: 12 }, (_, i) => ({ id: i, ts: '2027-01-01', penalty: '', time_ms: ms })) }) }; };
      const e = await import(web + '/events.js'), { store } = await import(web + '/store.js'), { LESSONS } = await import(web + '/two-text.js'), out = [];
      const next = opened => e.nextLesson('two', LESSONS, id => opened.includes(id))?.id, go = async opened => { await e.beginFromTimer('two', opened); out.push(next(opened)); };
      ms = null; await go([]);                                  // no solves: the first lesson
      ms = 4200; await go([]);                                  // level 4
      ms = 2500; await go(['cll']); out.push(asked);            // faster later on: nothing jumps, and the timer is not asked again
      store.setItem('start:two', 'new'); await go(['cll']);     // what you say yourself comes first
      console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert got == ["cube", "cll", "angles", 2, "cube"]
