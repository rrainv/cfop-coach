"""Motion: the cube player ends exactly where it was asked to however it is clicked, the motion system has one set of
numbers, and the timer takes its time before anything moves. The JavaScript runs in Node with a made-up clock."""
import json, os, re, shutil, subprocess, tempfile
from pathlib import Path

os.environ.setdefault("CFOP_DB", os.path.join(tempfile.mkdtemp(), "t.db"))

import pytest

ROOT = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def node(code, env=None):
    script = f"const web = process.argv[1] + '/'; {code}"
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-e", script, (ROOT / "web").as_uri()],
                       capture_output=True, text=True, encoding="utf-8", env={**os.environ, **(env or {})}, timeout=120)
    assert r.returncode == 0, r.stderr + r.stdout
    return json.loads(r.stdout.strip().splitlines()[-1])


# a clock that only moves when the test says so, for web/player-core.js
CLOCK = """
const { createMotion } = await import(web + 'player-core.js');
let t = 0, id = 0, alive = true, still = false, speed = 420, seen = [];
const frames = new Map(), timers = new Map();
const env = { now: () => t, frame: f => { frames.set(++id, f); return id; }, cancel: i => frames.delete(i),
  later: (f, ms) => { timers.set(++id, [t + ms, f]); return id; }, unlater: i => timers.delete(i), alive: () => alive, still: () => still };
const player = turns => createMotion({ turns, speed: () => speed, env, draw: v => seen.push({ ...v, t }) });
const step = ms => { for (let done = 0; done < ms; done += 16) { t += 16;
  for (const [k, [at, f]] of [...timers]) if (at <= t) { timers.delete(k); f(); }
  for (const [k, f] of [...frames]) { frames.delete(k); f(); } } };
const rest = () => step(60000);
const idle = () => frames.size + timers.size;
const TEN = [1, 1, 2, 1, 1, 1, 2, 1, 1, 1];
const where = m => [m.view().at, !!m.view().moving, m.view().playing];
const pos = v => v.at + (v.moving ? v.moving.frac : 0);
const print = x => console.log(JSON.stringify(x));
"""


def test_rapid_clicks_land_exactly_where_they_add_up_to():
    out = node(CLOCK + """
      const out = {}, m = player(TEN);
      for (let i = 0; i < 6; i++) m.step(1); rest(); out.six = where(m);
      m.jump(0); for (let i = 0; i < 25; i++) { m.step(1); step(16); } rest(); out.past = where(m);
      for (let i = 0; i < 4; i++) m.step(-1); rest(); out.back = where(m);
      m.jump(3); for (const by of [1, 1, -1, 1, -1, -1, 1]) { m.step(by); step(48); } rest(); out.mixed = where(m);
      for (let i = 0; i < 30; i++) m.step(-1); rest(); out.start = where(m); out.idle = idle(); print(out);""")
    assert out == {"six": [6, False, False], "past": [10, False, False], "back": [6, False, False],
                   "mixed": [4, False, False], "start": [0, False, False], "idle": 0}


def test_an_alg_flows_without_a_stop_between_turns_and_eases_in_and_out():
    out = node(CLOCK + """
      const m = player([1, 1, 1, 1, 1]); seen = []; let ended = 0; m.play(() => ended++); rest();
      const p = seen.map(pos), d = p.slice(1).map((v, i) => v - p[i]).filter((x, i) => seen[i + 1].t !== seen[i].t);
      const end = d.findLastIndex(x => x > 0); const run = d.slice(0, end + 1);
      print({ at: where(m), ended, idle: idle(), stops: run.slice(1, -1).filter(x => x < 1e-9).length,
        first: run[0], middle: run[run.length >> 1], last: run[run.length - 1], back: run.filter(x => x < 0).length });""")
    assert out["at"] == [5, False, False] and out["ended"] == 1 and out["idle"] == 0
    assert out["stops"] == 0 and out["back"] == 0
    assert out["first"] < out["middle"] / 2 and out["last"] < out["middle"]


def test_the_speed_control_is_kept():
    out = node(CLOCK + """
      const took = ms => { speed = ms; const m = player(Array(10).fill(1)); let at = 0; const t0 = t; m.play(() => { at = t - t0; }); rest(); return at; };
      print([took(900), took(420), took(190), took(3000)]);""")
    slow, normal, fast, drill = out
    assert slow > 1.8 * normal and normal > 1.8 * fast
    assert drill > 25000              # a drill that asks for three seconds a move still gets its rests


def test_pause_in_the_middle_of_a_turn_finishes_that_turn_and_no_more():
    out = node(CLOCK + """
      const m = player(TEN); m.play(); step(900); const before = m.view(); m.pause(); const at = before.at; rest();
      const a = where(m), idled = idle(); m.play(); rest();
      print({ moving: !!before.moving, at, paused: a, idled, resumed: where(m) });""")
    assert out["moving"] and out["paused"] == [out["at"] + 1, False, False] and out["idled"] == 0
    assert out["resumed"] == [10, False, False]


def test_step_back_in_the_middle_of_a_turn_plays_it_backwards():
    out = node(CLOCK + """
      const m = player(TEN); m.jump(4); m.step(1); step(200); const mid = pos(m.view()); seen = []; m.step(-1); rest();
      const p = seen.map(pos), end = where(m);
      m.play(); step(700); const playing = m.view(); m.step(-1); rest();
      print({ mid, end, highest: Math.max(...p), smooth: Math.max(...p.slice(1).map((v, i) => Math.abs(v - p[i]))), from: playing.at, moving: !!playing.moving, after: where(m) });""")
    assert 4 < out["mid"] < 5 and out["end"] == [4, False, False]
    assert out["highest"] < 5 and out["smooth"] < .4              # it goes back the way it came, without a jump
    assert out["moving"] and out["after"] == [out["from"], False, False]


def test_a_page_left_in_the_middle_of_a_turn_leaves_nothing_running():
    out = node(CLOCK + """
      const out = [], run = (leaveAt, begin) => { alive = true; const m = player(TEN); let ended = 0; begin(m, () => ended++); step(leaveAt);
        alive = false; const drawn = seen.length; rest(); out.push([idle(), ended, seen.length - drawn]); };
      run(200, (m, e) => m.play(e)); run(100, m => m.step(1));
      speed = 3000; run(1200, (m, e) => m.play(e));               // left during the rest between two moves
      still = true; run(500, (m, e) => m.play(e));
      print(out);""")
    assert out == [[0, 0, 0]] * 4


def test_without_motion_every_turn_is_a_cut():
    out = node(CLOCK + """
      still = true; const m = player(TEN); seen = []; m.step(1); m.step(1); const two = [where(m), idle()]; let ended = 0; m.play(() => ended++); rest();
      print({ two, end: where(m), ended, part: seen.filter(v => v.moving).length });""")
    assert out == {"two": [[2, False, False], 0], "end": [10, False, False], "ended": 1, "part": 0}


def test_the_stylesheet_and_the_script_have_the_same_motion_numbers_and_no_others():
    css = (ROOT / "web" / "style.css").read_text(encoding="utf-8")
    js = (ROOT / "web" / "motion.js").read_text(encoding="utf-8")
    for name, ms in re.findall(r"(fast|mid|slow): (\d+)", js):
        assert f"--t-{name}:{ms}ms" in css
    for name, var in (("EASE", "--ease"), ("EASE_IN", "--ease-in"), ("EASE_MOVE", "--ease-move")):
        value = re.search(rf"export const {name} = '([^']+)'", js)[1]
        assert f"{var}:{value}" in css
    loose = [x for x in re.findall(r"(?:transition|animation)[a-z-]*:([^;}]*)", css) if re.search(r"(?<![\w-])\d*\.?\d+m?s\b", x)]
    assert loose == []
    assert "infinite" not in css and "Infinity" not in js


def test_the_direction_of_a_page_change():
    out = node("""const { wayBetween: w } = await import(web + 'motion.js'); const p = (tab, arg, place = -1) => ({ tab, arg, place });
      console.log(JSON.stringify([w(null, p('oll', undefined, 2)), w(p('oll', undefined, 2), p('pll', undefined, 3)), w(p('pll', undefined, 3), p('oll', undefined, 2)),
        w(p('lessons', undefined, 1), p('lessons', 'route:cross')), w(p('lessons', 'route:cross'), p('lessons', 'route')),
        w(p('oll', undefined, 2), p('oll', undefined, 2)), w(p('oll', undefined, 2), p('oll', undefined, 2), true)]));""")
    assert out == [1, 1, -1, 1, -1, 0, -1]


def test_a_page_changes_once_even_when_the_browser_does_not_draw():
    """A minimised window never takes the picture of the old page. The click still has to work, and only once."""
    out = node("""const { leave } = await import(web + 'motion.js'); const out = [], style = {};
      globalThis.matchMedia = () => ({ matches: false }); const root = { dataset: {}, style: {} };
      for (const draws of [null, 5, 200]) { let n = 0, skipped = 0;
        globalThis.document = { documentElement: root, startViewTransition(f) { if (draws) setTimeout(f, draws); const never = Promise.resolve();
          return { ready: never, finished: never, updateCallbackDone: never, skipTransition() { skipped++; } }; } };
        leave({ style }, 1, () => n++); await new Promise(r => setTimeout(r, 300)); out.push([n, skipped]); }
      console.log(JSON.stringify(out)); process.exit(0);""")
    assert out == [[1, 1], [1, 0], [1, 1]]


def test_the_timer_takes_its_time_before_anything_moves():
    """Records the order of the clock being read and anything being animated or restyled, around start and stop."""
    out = node("""
      const { El, web: page, wait } = await import(process.argv[1] + '/../tests/page_stub.mjs');
      globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
      const events = []; const real = performance.now.bind(performance); performance.now = () => { events.push('time'); return real(); };
      El.prototype.animate = function () { events.push('motion'); return { cancel() {} }; };
      Object.defineProperty(El.prototype, 'className', { set() { events.push('look'); }, get() { return ''; }, configurable: true });
      const { mountTimer } = await import(page + 'timer.js'), root = new El('t');
      const t = mountTimer(root, { event: 'fto', session: 'x', hold: 0, scramble: () => Promise.resolve({ scramble: 'R', extra: {} }) });
      const key = n => document.ls[n].slice().forEach(f => f({ code: 'Space', key: ' ', target: {}, preventDefault() {} }));
      await wait(100); key('keydown'); await wait(40); events.length = 0; key('keyup'); const start = events.slice(0, 6);
      await wait(60); events.length = 0; key('keydown'); const stop = events.slice(0, 6);
      console.log(JSON.stringify({ start, stop })); t.destroy(); process.exit(0);""",
               {"BASE": "http://127.0.0.1:1", "WEB": (ROOT / "web").as_uri()})
    for moment in (out["start"], out["stop"]):
        assert moment[0] == "time" and "motion" in moment
